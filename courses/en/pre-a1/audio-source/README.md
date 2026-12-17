# P11 listening source (draft)

58 separate clip references. A E I O U B D P are the eight names specified by the curriculum. All files must be rendered and checked for intelligibility, pronunciation, distinct practice/test recordings, decoding and duration before release. Voice settings are proposed synthetic English UK/US and not native-speaker recordings. Never ship this source manifest as a learner-facing transcript. Audio-dependent assessment must fail closed when playback is unavailable. No media has been generated or validated by this commit.

## D013 contextual listening correction

The initial generator produces the original isolated synthetic utterances. The current 24 greeting clips are two-turn exchanges, assembled from the exact baseline `e8b841e613f7dfe4b09e962fa85eb813d1fea42e` recordings using `compose-p11-exchanges.mjs`. Reproduce them with `node courses/en/pre-a1/audio-source/rebuild-p11-exchanges.mjs`, then `node web/build-release.mjs --check`. Do not rerun the original generator over the current release: it produces isolated words. Letter clips unchanged. The two turns are independently recorded synthetic utterances from the same practice/assessment partition; not human dialogue recordings. Actual browser decoding and educational pilot feedback are required.
