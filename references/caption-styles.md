# Caption styles

Pass a preset name to the existing render command with `--style`. The renderer groups the reviewed transcript by word timing, pauses, and punctuation. Short phrases stay in place while the highlight follows speech. Captions fade during longer pauses and clear at the next phrase boundary.

| Preset | Type | Word treatment |
| --- | --- | --- |
| Bold | Montserrat Bold, uppercase | Warm yellow ink and a dark chip. The phrase lifts in. |
| Bounce | Bangers, uppercase | A spring-like entrance and a rotating accent palette. |
| Clean | Inter Bold | A mint underline. The phrase fades and lifts in gently. |
| Numeral | Montserrat Bold | An amber highlight. Digits roll inside a chip on the first amount in a phrase. |
| Rise | Montserrat Bold | A lavender highlight. Letters lift in on a selected longer word. |
| Studio | Inter Bold | Warm ink on a dark rounded panel. |

## Placement

Standard clips place captions 350 pixels above the bottom edge of the 1080 × 1920 frame. Podcast captions sit near the lower edge of the video window. Gameplay captions sit across the webcam seam, or near the top of a full-screen gameplay crop. The gameplay opening title takes priority for its first two seconds.

The type scales for long phrases. A feathered shadow sits behind the text in five presets. Studio uses its own panel. All fonts ship with the Remotion project.

The rolling digits and staggered lettering draw on [Subtle](https://github.com/0xpratzyy/subtle).
