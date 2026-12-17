# D014 human audio curation — staging only

14 individually sourced candidates: eight letter names, three greeting words, two authentic VOA exchanges, one complete British RP alphabet. File-page revisions, creator, license and source SHA-1 recorded in candidates.json. These metadata checks are not listening approval. CC BY-SA 3.0 assets and adaptations retain their own license and credit; VOA material is PD in the US, review redistribution jurisdiction before final adoption. Original recordings are not covered by the software license.

Run `python courses/en/audio-library/import-candidates.py` with Python, ffmpeg and ffprobe. It only downloads the fixed source files, checks their published SHA-1, decodes and records SHA-256/duration; no changes to active lesson audio, no auto-deploy. Downloaded originals must be listened to before acceptance. The catalog does not yet provide enough distinct verified recordings for all 58 existing item slots. Additional independently recorded voices needed; do not manufacture independence by transcoding or changing pitch. Keep transcript/answer keys aligned, add visible credits, and preserve protected CI. For now all records remain unassigned candidates. Do not merge or release this staging branch before completing the audio-quality correction and task ancestry/CI gates.

## Owner listening feedback — 2026-12-17

Owner reported that all 14 downloaded candidates played and sounded good on the local phone review page. Record this as positive owner playback/listening feedback on the initial candidate set, not a native-speaker linguistic audit or blanket redistribution approval. Exact local file bytes and the download report are not yet verified in the repository. All 14 remain unassigned until byte-level intake, rights and partition checks. Do not count reused recordings as independent assessment material. No learner release or P11 completion is claimed.

## Initial repository intake

See catalog.json and CREDITS.md for the twelve byte-verified staged originals. `node courses/en/audio-library/verify-staged-catalog.mjs` checks local source identity and catalog consistency. Two VOA files are held outside the repository. No recording is assigned to a scored bank yet.
