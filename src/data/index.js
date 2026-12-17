// حزمة البيانات كما وصلت من الملفات الخمسة (بدون أي تعديل على الأرقام أو الأسماء).
import ingredients from './ingredients.json';
import requirements from './requirements.json';
import bounds from './bounds.json';
import engineRules from './engine_rules.json';
import sources from './sources.json';
import pricesSample from './prices.sample.json';

export const data = { ingredients, requirements, bounds, engineRules, sources, pricesSample };
export { ingredients, requirements, bounds, engineRules, sources, pricesSample };
export default data;
