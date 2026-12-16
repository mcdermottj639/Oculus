// Each room owns its own selection, pagination and rendering.
import { makeInvestViews } from './invest.js?v=7bcdeaa';
import { makeOperations } from './operations.js?v=7bcdeaa';
import { makeSports } from './sports.js?v=7bcdeaa';
import { makeStudy } from './study.js?v=7bcdeaa';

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
