#!/usr/bin/env bash
# Platform-specific FFmpeg encoding for exported shorts
# Usage: bash scripts/export.sh --input-dir DIR [--platform youtube,instagram] [--output-dir DIR]
set -euo pipefail

INPUT_DIR=""
PLATFORM="youtube,instagram"
OUTPUT_DIR="$HOME/Videos/shorts"
FORCE="false"

while [[ $# -gt 0 ]]; do
    case "$1" in
        --input-dir) INPUT_DIR="$2"; shift 2 ;;
        --platform) PLATFORM="$2"; shift 2 ;;
        --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
        --force) FORCE="true"; shift ;;
        *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
done

if [ -z "$INPUT_DIR" ]; then
    echo '{"error":"Usage: export.sh --input-dir DIR [--platform youtube,tiktok,instagram,x (twitter) or all] [--output-dir DIR]"}'
    exit 1
fi

if [ ! -d "$INPUT_DIR" ]; then
    echo "{\"error\":\"Input directory not found: $INPUT_DIR\"}"
    exit 1
fi

if [ "$PLATFORM" = "all" ]; then
    platforms=(youtube tiktok instagram)
elif [[ "$PLATFORM" =~ ^(youtube|tiktok|instagram|x|twitter)(,(youtube|tiktok|instagram|x|twitter))*$ ]]; then
    IFS=, read -r -a platforms <<< "$PLATFORM"
else
    printf 'Unknown platform selection: %s\n' "$PLATFORM" >&2
    exit 1
fi

mkdir -p "$OUTPUT_DIR"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
encode_temp_dir=""
trap 'if [ -n "$encode_temp_dir" ]; then rm -rf -- "$encode_temp_dir"; fi' EXIT

# Detect GPU for NVENC
HAS_NVENC="false"
if command -v nvidia-smi &>/dev/null && command -v ffmpeg &>/dev/null; then
    if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q "h264_nvenc"; then
        HAS_NVENC="true"
    fi
fi

encode_ffmpeg() {
    local input="$1" output="$2" threads="$3"
    shift 3

    ffmpeg -nostdin -hide_banner -loglevel error -y \
        -filter_threads "$threads" -threads "$threads" -i "$input" \
        "$@" -threads "$threads" -pix_fmt yuv420p -movflags +faststart "$output"
}

encode_youtube() {
    local input="$1" output="$2" threads="$3" use_nvenc="$4" preset="$5"
    local codec_args=(-c:v libx264 -preset "$preset")
    if [ "$use_nvenc" = "true" ]; then
        codec_args=(-c:v h264_nvenc -preset p5 -tune hq)
    fi
    encode_ffmpeg "$input" "$output" "$threads" "${codec_args[@]}" \
        -b:v 12M -maxrate 14M -bufsize 24M \
        -profile:v high -level 4.2 \
        -af loudnorm=I=-14:TP=-1:LRA=11 \
        -c:a aac -b:a 192k -ar 48000
}

encode_tiktok() {
    local input="$1" output="$2" threads="$3" use_nvenc="$4" preset="$5"
    local codec_args=(-c:v libx264 -preset "$preset" -crf 18)
    if [ "$use_nvenc" = "true" ]; then
        codec_args=(-c:v h264_nvenc -preset p5 -tune hq -cq 18)
    fi
    encode_ffmpeg "$input" "$output" "$threads" "${codec_args[@]}" \
        -maxrate 10M -bufsize 20M \
        -af loudnorm=I=-14:TP=-1:LRA=11 \
        -c:a aac -b:a 128k -ar 44100
}

encode_instagram() {
    local input="$1" output="$2" threads="$3" use_nvenc="$4" preset="$5"
    local codec_args=(-c:v libx264 -preset "$preset")
    if [ "$use_nvenc" = "true" ]; then
        codec_args=(-c:v h264_nvenc -preset p5 -tune hq)
    fi
    encode_ffmpeg "$input" "$output" "$threads" "${codec_args[@]}" \
        -b:v 4500k -maxrate 5000k -bufsize 10M \
        -profile:v high -level 4.2 \
        -af loudnorm=I=-14:TP=-1:LRA=11 \
        -c:a aac -b:a 128k -ar 44100
}

encode_x() {
    local input="$1" output="$2" threads="$3" use_nvenc="$4" preset="$5"
    local codec_args=(-c:v libx264 -preset "$preset")
    if [ "$use_nvenc" = "true" ]; then
        codec_args=(-c:v h264_nvenc -preset p5 -tune hq)
    fi
    encode_ffmpeg "$input" "$output" "$threads" "${codec_args[@]}" \
        -vf scale=720:1280,setsar=1,fps=30 \
        -b:v 5000k -maxrate 5000k -bufsize 10M \
        -profile:v high -level 4.1 -bf 0 \
        -af loudnorm=I=-14:TP=-1:LRA=11 \
        -c:a aac -b:a 128k -ar 48000 -ac 2
}

# Process each rendered short
RESULTS=()
COUNT=0

for input_file in "$INPUT_DIR"/short_*.mp4; do
    [ -f "$input_file" ] || continue
    COUNT=$((COUNT + 1))

    base=$(basename "$input_file" .mp4)
    num="${base#short_}"

    for plat in "${platforms[@]}"; do
        case "$plat" in
            youtube)  suffix="_yt"; encode_func="encode_youtube" ;;
            tiktok)   suffix="_tt"; encode_func="encode_tiktok" ;;
            instagram) suffix="_ig"; encode_func="encode_instagram" ;;
            x|twitter) plat="x"; suffix="_x"; encode_func="encode_x" ;;
        esac

        output_file="$OUTPUT_DIR/short_${num}${suffix}.mp4"

        # Skip if output already exists (use --force to overwrite)
        if [ -f "$output_file" ] && [ "$FORCE" != "true" ]; then
            size=$(du -k "$output_file" | cut -f1)
            size_mb=$(echo "scale=1; $size / 1024" | bc)
            duration=$(ffprobe -v quiet -show_entries format=duration -of csv=p=0 "$output_file" 2>/dev/null)
            duration_int=$(printf "%.0f" "$duration" 2>/dev/null || echo "0")
            RESULTS+=("{\"file\":\"$output_file\",\"platform\":\"$plat\",\"duration\":\"${duration_int}s\",\"size_mb\":$size_mb,\"skipped\":true}")
            continue
        fi

        threads=$(node "$SCRIPT_DIR/memory_budget.mjs")
        cpu_preset=fast
        if [ "$threads" -ge 4 ]; then cpu_preset=slow; fi
        encode_temp_dir=$(mktemp -d "$OUTPUT_DIR/.encode.XXXXXXXX")
        temporary_file="$encode_temp_dir/output.mp4"
        if ! "$encode_func" "$input_file" "$temporary_file" "$threads" "$HAS_NVENC" "$cpu_preset"; then
            printf 'FFmpeg failed for %s. Retrying on CPU with one thread.\n' "$output_file" >&2
            if ! "$encode_func" "$input_file" "$temporary_file" 1 false veryfast; then
                printf 'FFmpeg could not encode %s.\n' "$output_file" >&2
                exit 1
            fi
        fi
        mv -f -- "$temporary_file" "$output_file"
        rmdir -- "$encode_temp_dir"
        encode_temp_dir=""

        # Get file info
        size=$(du -k "$output_file" | cut -f1)
        size_mb=$(echo "scale=1; $size / 1024" | bc)
        duration=$(ffprobe -v quiet -show_entries format=duration -of csv=p=0 "$output_file" 2>/dev/null)
        duration_int=$(printf "%.0f" "$duration" 2>/dev/null || echo "0")

        RESULTS+=("{\"file\":\"$output_file\",\"platform\":\"$plat\",\"duration\":\"${duration_int}s\",\"size_mb\":$size_mb}")
    done
done

# Build JSON output
RESULTS_JSON=$(printf '%s\n' "${RESULTS[@]}" | paste -sd ',' | sed 's/^/[/' | sed 's/$/]/')

cat <<EOF
{
  "action": "export",
  "platform": "$PLATFORM",
  "nvenc": $HAS_NVENC,
  "shorts_exported": $COUNT,
  "output_dir": "$OUTPUT_DIR",
  "files": $RESULTS_JSON
}
EOF
