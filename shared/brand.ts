import brand from '../brand.json' with { type: 'json' };

export const { workshopName } = brand;
export const workshopNameHtml = workshopName.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
