export const percent = (value: number, digits = 1) => {
  const rounded = Math.abs(value).toFixed(digits);
  return (Number(rounded) === 0 ? '' : value < 0 ? '−' : '+') + rounded + '%';
};
export const dollars = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
export const budgetNames = { loose: 'Loose', medium: 'Medium', tight: 'Tight' } as const;
export const designNames = { naive_user: 'Usual A/B', budget_split: 'Split budget', switchback: 'Switch every 4 hours', cluster: 'Category split' } as const;

