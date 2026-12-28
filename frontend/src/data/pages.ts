export const tagline = 'Ad auction A/B test simulator';

// first is the page heading, shown while the app is still loading
export type Page = { title: string; description: string; image: string; imageAlt: string; first?: string };

export const firstSize = (path: string) => path === '/check' || path === '/plan' ? 'd2' : 'd1';

// one entry per page: used by the browser tab, search results and shared links
export const pages = {
  '/': {
    title: `Same Wallet | ${tagline}`,
    description: 'Is your A/B test win real? Two versions of an ad share one budget, so a test can count moved money as a win. See it happen, then check your own.',
    first: 'Two versions.\nOne wallet.',
    image: '/share.png', imageAlt: 'Is your A/B test win real? A wallet card split in two: the test reports +22.2%, the real gain is $0.',
  },
  '/today': {
    title: 'What can I spend today? | Same Wallet',
    description: 'Enter your monthly ad budget and your spend so far. See how much is left for today and when the money runs out. Nothing leaves your browser.',
    image: '/share/today.png', imageAlt: 'A wallet card that shows how much of a monthly ad budget is spent.',
  },
  '/play': {
    title: 'Would you ship it? | Same Wallet',
    description: 'Read six ad test results and decide which ones to launch. Then turn over each card to see what really happened.',
    image: '/share/play.png', imageAlt: 'A metal card with a test result of +5.0% and the question: would you ship it?',
  },
  '/check': {
    title: 'A/B test check: new money, or moved money? | Same Wallet',
    description: 'Enter four revenue numbers from your ad test and see how much of the win may be money moved from the old version. Your numbers stay in your browser.',
    first: 'New money, or moved money?',
    image: '/share/check.png', imageAlt: 'Two wallet cards, before and during a test, with the new version taking a bigger share.',
  },
  '/plan': {
    title: 'Four ways to split an ad test | Same Wallet',
    description: 'Usual A/B, split budget, take turns or split by category. See what each test design splits and which one fits your ad budgets.',
    first: 'Four ways to split a wallet.',
    image: '/share/plan.png', imageAlt: 'Four small pictures, one for each way to split an ad test.',
  },
  '/research': {
    title: 'Interference in ad auction experiments | Same Wallet',
    description: 'A simulated ad market that lives the same day twice to find the real effect. Test your own estimator against it with one Python function.',
    first: 'Live the same \nday twice.',
    image: '/share/research.png', imageAlt: 'The same market shown twice, once with the old version and once with the new one.',
  },
  '/methodology': {
    title: 'Methodology: every number has a receipt | Same Wallet',
    description: 'All 23 equations behind Same Wallet in LaTeX, each with one plain sentence and the Python code that computes it.',
    image: '/share/methodology.png', imageAlt: 'A printed receipt that goes from revenue per auction to a launch decision.',
  },
  '/about': {
    title: 'About the project | Same Wallet',
    description: 'Why a test on shared ad budgets can pick the wrong winner, how this project finds the real effect, and what is still being built.',
    first: 'A test can pick \nthe wrong winner.',
    image: '/share/about.png', imageAlt: 'Three bars show the same $100 moving from the old version to the new one.',
  },
  '/authors': {
    title: 'An Nguyen and Toan Nguyen | Same Wallet',
    description: 'Meet the two people behind Same Wallet: An Nguyen on experiments and statistics, Toan Nguyen on auctions and the simulator.',
    first: 'Two authors.\nOne wallet.',
    image: '/share/authors.png', imageAlt: 'Two metal cards with the names of the authors.',
  },
} satisfies Record<string, Page>;

export type Path = keyof typeof pages;
