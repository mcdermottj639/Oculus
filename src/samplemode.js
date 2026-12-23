// Sample mode shows every screen filled with made-up data, for test copies and layout checks.
// It is on only with ?sample=1 in the address, or <html data-sample="1"> in a packaged copy.
// It is never remembered and never stands in for a feed that failed. While it is on, the app
// reads no feed, no account file and nothing the visitor saved, and it says "Sample", not "live".
const wanted = () => {
  try {
    if (new URLSearchParams(globalThis.location?.search || '').get('sample') === '1') return true;
  } catch {
    /* an unusual address is not a request for samples */
  }
  return globalThis.document?.documentElement?.dataset?.sample === '1';
};
export const SAMPLE = wanted();

// Pick the wording for a screen: the real words, or the ones that suit made-up data.
export const say = (real, sample) => (SAMPLE ? sample : real);
export const LIVE = say('Live', 'Sample');
export const ESPN = say('ESPN', 'Sample');

let pack = null;
// Everything the app would fetch is answered from the pack instead. Call before the first read.
export async function startSamples() {
  if (!SAMPLE) return;
  pack = await import('./sample.js');
  const network = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input, init) => pack.answer(input) ?? network(input, init);
}
// Saved Sports Hub copies on this device. Sample mode never opens the visitor's own.
export const deviceCopy = (key) => (SAMPLE ? (pack?.saved[key] ?? null) : localStorage.getItem(key));
