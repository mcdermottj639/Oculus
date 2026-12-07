// App launch destinations and the local FP513 deck. Room data comes from live.js.
export const APPS = [
  {
    id: 'portfolio',
    name: 'Portfolio',
    note: 'Investments',
    url: 'https://mcdermottj639.github.io/portfolio-dashboard/',
  },
  { id: 'ops', name: 'Operations HQ', note: 'Projects', url: 'https://mcdermottj639.github.io/Operations-HQ/' },
  { id: 'sports', name: 'Sports Hub', note: 'Models', url: 'https://mcdermottj639.github.io/Sports-Hub/' },
  {
    id: 'survivor',
    name: 'Family Survivor',
    note: 'Pool',
    url: 'https://mcdermottj639.github.io/family-survivor/',
  },
  { id: 'caddie', name: 'Caddie HQ', note: 'Golf', url: 'https://mcdermottj639.github.io/Golf/' },
  { id: 'cfp', name: 'CFP Study Lab', note: 'Study', url: 'https://mcdermottj639.github.io/CFP-Study-Lab/' },
];

export const appById = (id) => APPS.find((a) => a.id === id);

// FP513 Investment Planning cards. Standard CFP formulas and definitions.
export const CARDS = [
  [
    'A stock has a beta of 1.3. What does that tell you?',
    'It tends to move about 30% more than the market. Beta measures systematic risk.',
  ],
  ['What kind of risk does standard deviation measure?', 'Total risk: systematic plus unsystematic.'],
  [
    'Sharpe ratio formula?',
    '(Portfolio return − risk-free rate) ÷ portfolio standard deviation. Uses total risk.',
  ],
  ['Treynor ratio formula?', '(Portfolio return − risk-free rate) ÷ portfolio beta. Uses systematic risk.'],
  ["Jensen's alpha formula?", 'Actual return − [risk-free rate + beta × (market return − risk-free rate)].'],
  ['CAPM required return?', 'Risk-free rate + beta × (market return − risk-free rate).'],
  [
    'R-squared is below 70. What does that mean for beta?',
    'Beta is not a reliable risk measure. Use standard deviation and the Sharpe ratio instead.',
  ],
  ['Coefficient of variation?', 'Standard deviation ÷ mean return. Risk per unit of return; lower is better.'],
  ['Higher duration means what for a bond?', 'More price sensitivity to interest rate changes.'],
  [
    'Estimate a bond price change with modified duration.',
    '% price change ≈ −modified duration × change in yield.',
  ],
  ['Duration of a zero-coupon bond?', 'Equal to its maturity.'],
  [
    'Weak-form efficient market?',
    'Prices reflect all past price and volume data, so technical analysis does not earn excess returns.',
  ],
  [
    'Semi-strong-form efficient market?',
    'Prices reflect all public information, so fundamental analysis does not earn excess returns.',
  ],
  ['Strong-form efficient market?', 'Prices reflect all information, public and private.'],
  [
    'Two assets have a correlation of −1. What can happen to risk?',
    'It can be eliminated with the right weights. Perfect negative correlation gives the most diversification.',
  ],
  ['Constant growth dividend discount model?', 'Value = next year’s dividend ÷ (required return − growth rate).'],
  ['Can unsystematic risk be diversified away?', 'Yes. It is company- or industry-specific risk.'],
  [
    'Geometric vs arithmetic mean return?',
    'Geometric is the compound rate and is never higher than the arithmetic mean.',
  ],
  ['Sortino ratio formula?', '(Portfolio return − minimum acceptable return) ÷ downside deviation.'],
  ['Information ratio formula?', '(Portfolio return − benchmark return) ÷ tracking error.'],
];
