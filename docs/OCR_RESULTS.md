# Local OCR benchmark · 3.0 preview

The test used 60 synthetic two-line cards and 60 degraded variants. Each card had one Devanagari line and one English line. Six themes, ten years, five font sizes and Noto Sans were used. No personal data or real IDs were included.

| Test | Hindi edits / words | English edits / words | English word error rate |
| --- | --- | --- | --- |
| 2.2 clean | 0 / 230 | 30 / 190 | 15.79% |
| 2.3 clean | 0 / 230 | 0 / 190 | 0% |
| 2.3 degraded | 0 / 230 | 0 / 190 | 0% |

The degraded copies were resized to 800 × 208, blurred, rotated by up to two degrees and given reduced contrast. The local pipeline applies EXIF orientation, median filtering, contrast adjustment and small-angle deskew. Tesseract used English first, Hindi second and page segmentation mode 6. Scores use case-insensitive word edit distance.

These repeated templates are a regression check. They do not establish accuracy on real phone photos, handwriting, forms or mixed scripts on a single line. Confirm important dates against the original.

## 3.0 preview

The expanded set covers 20 synthetic topics in three styles (Noto Sans, Noto Serif and Noto Sans Bold). Each style uses both scripts. A second pass adds seeded noise, perspective distortion, rotation, resizing, reduced contrast and blur.

| Sample | Hindi edits / words | English edits / words |
| --- | --- | --- |
| 60 clean cards | 1 / 219 (0.46%) | 0 / 183 (0%) |
| 60 degraded cards | 1 / 219 (0.46%) | 0 / 183 (0%) |

The word counts differ from earlier runs. These results measure recognition on the generated cards only. Real phone photos remain untested.

## Small-image retest

The earlier Hindi errors included a short word read as Latin letters and a vowel error after rotation. The new preprocessing step doubles the dimensions of small cards before recognition while keeping the longest side within 2,600 pixels. Recognition still runs locally with English and Hindi together.

| Synthetic cards | Hindi edits / words | English edits / words |
| --- | --- | --- |
| 60 clean | 0 / 219 | 0 / 183 |
| 60 with noise, perspective and blur | 0 / 219 | 0 / 183 |
| 60 with those distortions and lower brightness | 0 / 219 | 0 / 183 |

These are repeat measurements on the same 20 topics in three font styles. No new documents from families were tested. Performance on unseen scenes, handwriting and real phone pictures remains unknown.
