#!/usr/bin/env bash
# Post-render validation for exported shorts
# Usage: bash scripts/validate.sh --output-dir DIR
# Output: JSON with pass/fail per file, issues[], and summary
set -euo pipefail

OUTPUT_DIR=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
        *) echo "Unknown option: $1" >&2; exit 1 ;;
    esac
done

if [ -z "$OUTPUT_DIR" ]; then
    echo '{"pass":false,"error":"Usage: validate.sh --output-dir DIR"}'
    exit 1
fi

if [ ! -d "$OUTPUT_DIR" ]; then
    jq -cn --arg error "Output directory not found: $OUTPUT_DIR" '{pass: false, error: $error}'
    exit 1
fi

# Platform file size limits (bytes)
LIMIT_YT=$((256 * 1024 * 1024))
LIMIT_TT=$((287 * 1024 * 1024))
LIMIT_IG=$((250 * 1024 * 1024))
LIMIT_X=$((512 * 1024 * 1024))

RESULTS=()
TOTAL=0
PASSED=0
FAILED=0

for file in "$OUTPUT_DIR"/short_*.mp4; do
    [ -f "$file" ] || continue
    TOTAL=$((TOTAL + 1))
    ISSUES=()
    basename=$(basename "$file")

    # 1. Check file is playable (ffprobe returns valid streams)
    if ! ffprobe -v quiet -show_entries format=duration -of csv=p=0 "$file" &>/dev/null; then
        ISSUES+=("File is not playable or corrupt")
    fi

    # 2. Check the platform's export resolution
    expected_width=1080
    expected_height=1920
    if [[ "$basename" == *_x.mp4 ]]; then
        expected_width=720
        expected_height=1280
    fi
    width=$(ffprobe -v quiet -select_streams v:0 -show_entries stream=width -of csv=p=0 "$file" 2>/dev/null | tr -d ',' || echo "0")
    height=$(ffprobe -v quiet -select_streams v:0 -show_entries stream=height -of csv=p=0 "$file" 2>/dev/null | tr -d ',' || echo "0")
    if [ "$width" != "$expected_width" ] || [ "$height" != "$expected_height" ]; then
        ISSUES+=("Resolution is ${width}x${height}, expected ${expected_width}x${expected_height}")
    fi

    # 3. Check audio track exists
    audio_codec=$(ffprobe -v quiet -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$file" 2>/dev/null | tr -d ',' || echo "")
    if [ -z "$audio_codec" ]; then
        ISSUES+=("No audio track found")
    fi

    # 4. Check audio isn't silent (mean volume above -60 dB)
    if [ -n "$audio_codec" ]; then
        if audio_stats=$(ffmpeg -nostdin -threads 1 -filter_threads 1 -i "$file" \
            -map 0:a:0 -af volumedetect -f null - 2>&1); then
            mean_vol=$(sed -n 's/.*mean_volume: \(.*\) dB/\1/p' <<< "$audio_stats")
            # Compare as integer (bash can't do float comparison natively)
            mean_int=$(printf "%.0f" "${mean_vol:--99}")
            if [ "$mean_int" -le -60 ]; then
                ISSUES+=("Audio appears silent (mean volume: ${mean_vol:-unavailable} dB)")
            fi
        else
            ISSUES+=("Audio could not be decoded")
        fi
    fi

    # 5. Check duration is within shorts range (3-90 seconds)
    duration=$(ffprobe -v quiet -show_entries format=duration -of csv=p=0 "$file" 2>/dev/null || echo "0")
    dur_int=$(printf "%.0f" "$duration" 2>/dev/null || echo "0")
    if [ "$dur_int" -lt 3 ] || [ "$dur_int" -gt 90 ]; then
        ISSUES+=("Duration ${dur_int}s is outside 3-90s range")
    fi

    # 6. Check file size against platform limit
    file_size=$(stat -c%s "$file" 2>/dev/null || stat -f%z "$file" 2>/dev/null || echo "0")
    size_tenths=$((file_size * 10 / 1048576))
    size_mb="$((size_tenths / 10)).$((size_tenths % 10))"

    platform="unknown"
    limit=0
    case "$basename" in
        *_yt.mp4) platform="youtube"; limit=$LIMIT_YT ;;
        *_tt.mp4) platform="tiktok"; limit=$LIMIT_TT ;;
        *_ig.mp4) platform="instagram"; limit=$LIMIT_IG ;;
        *_x.mp4)  platform="x"; limit=$LIMIT_X ;;
    esac

    if [ "$limit" -gt 0 ] && [ "$file_size" -gt "$limit" ]; then
        limit_mb=$((limit / 1048576))
        ISSUES+=("File size ${size_mb}MB exceeds ${platform} limit of ${limit_mb}MB")
    fi

    # 7. Check video codec is H.264
    video_codec=$(ffprobe -v quiet -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$file" 2>/dev/null | tr -d ',' || echo "")
    if [ "$video_codec" != "h264" ]; then
        ISSUES+=("Video codec is ${video_codec}, expected h264")
    fi

    file_pass=true
    issues_json='[]'
    if [ ${#ISSUES[@]} -eq 0 ]; then
        PASSED=$((PASSED + 1))
    else
        FAILED=$((FAILED + 1))
        file_pass=false
        issues_json=$(jq -cn '$ARGS.positional' --args "${ISSUES[@]}")
    fi
    RESULTS+=("$(jq -cn --arg file "$basename" --arg platform "$platform" \
        --arg duration "${dur_int}s" --argjson size_mb "$size_mb" \
        --argjson pass "$file_pass" --argjson issues "$issues_json" \
        '{$file, $platform, $duration, $size_mb, $pass, $issues}')")
done

if [ $TOTAL -eq 0 ]; then
    echo '{"pass":false,"error":"No short_*.mp4 files found in output directory"}'
    exit 1
fi

# Build JSON output
RESULTS_JSON=$(printf '%s\n' "${RESULTS[@]}" | jq -cs .)
ALL_PASS="false"
[ $FAILED -eq 0 ] && ALL_PASS="true"

cat <<EOF
{
  "action": "validate",
  "pass": $ALL_PASS,
  "total": $TOTAL,
  "passed": $PASSED,
  "failed": $FAILED,
  "files": $RESULTS_JSON
}
EOF

[ "$ALL_PASS" = true ]
