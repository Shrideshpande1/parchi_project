/**
 * All money in this API is an integer number of paise.
 * Rs 810.00 === 81000. The client formats; the server never uses floats.
 */
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);
export const toRupees = (paise) => Number(paise || 0) / 100;
export const formatInr = (paise) =>
  '\u20B9' + (Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
