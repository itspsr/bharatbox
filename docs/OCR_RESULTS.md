# Local OCR benchmark · 2.2 beta

The test used 60 synthetic two-line cards, six themes, ten years, five font sizes and Noto Sans. Each card had one Devanagari line and one English line. No family data or real IDs were used.

| Line | Reference words | Edits | Word error rate |
| --- | --- | --- | --- |
| Hindi | 230 | 0 | 0% |
| English | 190 | 30 | 15.79% |

The local run used Tesseract with Hindi and English packs and page segmentation mode 6. Scores use case-insensitive word edit distance. These repeated clean templates do not measure real phone photos, handwriting, forms or mixed scripts on a single line. Confirm important dates against the original.
