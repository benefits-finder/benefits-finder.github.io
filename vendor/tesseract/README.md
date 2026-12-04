# On-device photo reading (Tesseract.js)

Used only by the housing notice helper, and only after someone picks a photo.
Everything here is served from this site, so a photo and its text never leave
the person's device. `index.html` passes `workerPath`, `corePath` and `langPath`
pointing at this folder, which overrides the library's default CDN addresses.

- `tesseract.min.js`, `worker.min.js`: tesseract.js 7.0.0 (Apache 2.0, see LICENSE-tesseract.js.md)
- `core/`: tesseract.js-core 7.0.0, the three LSTM-only builds the worker picks between (Apache 2.0)
- `lang/`: English and Spanish `4.0.0_best_int` data from @tesseract.js-data/eng and /spa 1.0.0

To update: `npm pack tesseract.js tesseract.js-core @tesseract.js-data/eng @tesseract.js-data/spa`,
copy the same files, and check that `worker.min.js` still chooses between
`tesseract-core-lstm`, `-simd-lstm` and `-relaxedsimd-lstm`.
