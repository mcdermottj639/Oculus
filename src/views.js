// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=cb12f32';
import { makeOperations } from './operations.js?v=cb12f32';
import { makeSports } from './sports.js?v=cb12f32';
import { makeStudy } from './study.js?v=cb12f32';

export function makeViews(context) {
  const investments = makeInvestViews(context);
  return {
    ...investments.views,
    tickerText: investments.tickerText,
    ...makeOperations(context),
    ...makeSports(context),
    ...makeStudy(context),
  };
}
