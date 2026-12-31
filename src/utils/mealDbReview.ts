import { applyPublishedIngredients, publishedMeals, reviewedTitles } from './mealDbSources.ts';
import type { Ingredient, Recipe } from '../types';

// Exact English ingredient fields from TheMealDB. Do not apply to arbitrary Vietnamese text.
const names: Record<string, string> = {
  lime: 'Chanh xanh', rocket: 'Rau arugula', grits: 'Bột ngô xay thô (grits)',
  swede: 'Củ cải Thụy Điển (rutabaga)', farfalle: 'Mì nơ farfalle', 'bowtie pasta': 'Mì nơ',
  'pitted dates': 'Chà là bỏ hạt', 'morning glory': 'Rau muống', 'scotch bonnet': 'Ớt Scotch bonnet',
  'bouquet garni': 'Bó rau thơm nấu nước dùng', 'water chestnut': 'Củ năng', 'wood ear mushrooms': 'Mộc nhĩ',
  'black eyed peas': 'Đậu mắt đen', 'butter beans': 'Đậu lima', 'ground nut oil': 'Dầu đậu phộng',
  'dried leaves of summer savoury': 'Lá húng mặn khô', 'ginger paste': 'Gừng nghiền',
  'ground cardamom': 'Bạch đậu khấu xay (cardamom)',
  'chicken liver': 'Gan gà', 'chicken legs': 'Đùi gà', 'lamb shanks': 'Bắp chân cừu',
  'lamb mince': 'Thịt cừu băm', 'lamb stock': 'Nước dùng cừu', 'beef shin': 'Bắp bò',
  'chicken stock cube': 'Viên nước dùng gà', 'vegetable stock cube': 'Viên nước dùng rau củ',
  'seafood stock': 'Nước dùng hải sản', 'salt cod': 'Cá tuyết muối', 'white fish': 'Cá thịt trắng',
  'oyster mushrooms': 'Nấm bào ngư', 'duck sauce': 'Sốt chấm vịt kiểu Hoa',
  'semolina': 'Bột semolina', 'puff pastry': 'Bột bánh ngàn lớp', 'filo pastry': 'Lá bột filo',
  'egg roll wrappers': 'Vỏ bánh chả giò', 'egg wash': 'Trứng đánh để phết bánh',
  'corn tortillas': 'Bánh tortilla ngô', 'flour tortillas': 'Bánh tortilla bột mì',
  'potato starch': 'Tinh bột khoai tây', 'rye flour': 'Bột lúa mạch đen', 'buckwheat flour': 'Bột kiều mạch',
  'bok choi': 'Cải thìa', celeriac: 'Củ cần tây', prunes: 'Mận khô',
  'ground cinnamon': 'Bột quế', 'ground clove': 'Đinh hương xay', 'ground nutmeg': 'Nhục đậu khấu xay',
  'ground cumin': 'Bột cumin', 'ground coriander': 'Hạt ngò xay', 'ground allspice': 'Tiêu Jamaica xay',
  'lemon grass stalks': 'Sả cây', 'goat meat': 'Thịt dê', 'goats cheese': 'Phô mai dê',
  'chinese long beans': 'Đậu đũa', 'coconut flakes': 'Dừa bào', 'rose water': 'Nước hoa hồng',
  'orange blossom water': 'Nước hoa cam', 'dill pickles': 'Dưa chuột muối thì là',
  'tinned tomatos': 'Cà chua đóng hộp', 'tomato paste': 'Cà chua cô đặc', 'ice cream': 'Kem lạnh',
  'minced garlic': 'Tỏi băm', 'spring onions': 'Hành lá', 'peanut oil': 'Dầu đậu phộng',
  beer: 'Bia', 'hotsauce': 'Sốt cay', 'pork chops': 'Sườn cốt lết heo', 'beef fillet': 'Thăn bò',
  'thai red curry paste': 'Sốt cà ri đỏ Thái', 'brown rice noodles': 'Bún gạo lứt',
  'fried ripe plantains': 'Chuối plantain chín chiên', 'sesame seeds': 'Hạt mè',
  'corned beef': 'Thịt bò muối', 'lemongrass stalks': 'Sả cây', 'sea bass fillets': 'Phi lê cá vược',
  'dried fruit': 'Trái cây khô', 'desiccated coconut': 'Cơm dừa sấy', 'frozen peas': 'Đậu Hà Lan đông lạnh',
  'pita bread': 'Bánh mì pita', 'naan bread': 'Bánh mì naan', 'white chocolate': 'Sô cô la trắng',
  'baked beans': 'Đậu hầm sốt', 'habanero pepper': 'Ớt habanero', 'sichuan pepper': 'Tiêu Tứ Xuyên',
  'refried beans': 'Đậu nghiền chiên', 'cornmeal': 'Bột ngô xay', 'peanut butter': 'Bơ đậu phộng',
};

const measureUnits: Record<string, string> = {
  qt: 'qt', tub: 'hộp', tubs: 'hộp', pinches: 'nhúm', 'nhúm': 'nhúm',
  tbs: 'muỗng canh', ounces: 'oz', pounds: 'lb', ounce: 'oz', parts: 'phần', handful: 'nắm', pinch: 'nhúm', cup: 'chén', cups: 'chén', tsp: 'muỗng cà phê', teaspoon: 'muỗng cà phê', teaspoons: 'muỗng cà phê',
  tbsp: 'muỗng canh', tblsp: 'muỗng canh', tablespoon: 'muỗng canh', tablespoons: 'muỗng canh',
  clove: 'tép', cloves: 'tép', g: 'g', kg: 'kg', ml: 'ml', oz: 'oz', lb: 'lb', lbs: 'lb',
  grams: 'g', gram: 'g', l: 'l', slice: 'lát', slices: 'lát', cans: 'lon', can: 'lon',
  sticks: 'thanh', sprigs: 'nhánh', sprig: 'nhánh', bunch: 'bó', leaves: 'lá', strips: 'dải',
};
const prep: Record<string, string> = {
  'cắt mỏng': 'thái lát mỏng', 'thin cut': 'thái lát mỏng',
  'large chopped': 'cỡ lớn, cắt nhỏ', 'medium chopped': 'cỡ vừa, cắt nhỏ', 'finely sliced': 'thái lát mỏng',
  'peeled and chopped': 'gọt vỏ, cắt nhỏ', 'cut thin wedges': 'bổ múi cau mỏng', 'medium finely diced': 'cỡ vừa, cắt hạt lựu nhỏ',
  'small finely diced': 'cỡ nhỏ, cắt hạt lựu nhỏ', dried: 'khô', mashed: 'nghiền', ground: 'xay', shredded: 'thái sợi',
  chopped: 'cắt nhỏ', 'finely chopped': 'băm nhỏ', sliced: 'thái lát', 'sliced thinly': 'thái lát mỏng',
  'thinly sliced': 'thái lát mỏng', minced: 'băm nhuyễn', 'peeled crushed': 'bóc vỏ, đập dập',
  diced: 'cắt hạt lựu', beaten: 'đánh tan', grated: 'bào nhỏ', crushed: 'đập dập', peeled: 'gọt vỏ',
  large: 'cỡ lớn', medium: 'cỡ vừa', small: 'cỡ nhỏ', melted: 'đun chảy', softened: 'để mềm',
};
const fractions: Record<string, string> = { '½':'1/2', '¼':'1/4', '¾':'3/4', '⅓':'1/3', '⅔':'2/3', '⅛':'1/8' };

export function reviewIngredient(i: Ingredient, rawMeasure: string): Ingredient {
  const key = (i.nameEn || i.name).trim().toLowerCase();
  const translated = Object.hasOwn(names, key) ? names[key] : undefined;
  const name = translated && !i.name.startsWith(translated + ', ') ? translated : i.name;
  const base = { ...i, name, amount: i.amount.trim() || 'chưa ghi lượng' };
  // Scale the number of nests, never their diameter.
  if (key === 'meringue nests') {
    const size = rawMeasure.trim().match(/^(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*cm$/i);
    if (size) return { ...base, amount: size[1], unit: `cái (${size[2]} cm)` };
  }
  const text = rawMeasure.trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/([½¼¾⅓⅔⅛])/g, (_, glyph) => ' ' + fractions[glyph]).trim().replace(/\s+/g, ' ');
  const quantity = (amount: string, unit: string, note = '') =>
    ({ ...base, name: note && !name.endsWith(note) ? name + ', ' + note : name, amount, unit });
  const cans = text.match(/^(\d+)\s+(?:x\s*)?(\d+)\s*g\s+(?:lon|cans?|tins?)$/);
  if (cans) return quantity(cans[1], 'lon (' + cans[2] + ' g/lon)');
  if (text === 'splash' || text === 'drizzle') return quantity('một ít', '');
  if (text === 'knob') return quantity('một miếng nhỏ', '');
  if (text === '5 chopped cloves' && key === 'garlic') return quantity('5', 'tép', 'băm nhỏ');
  if (text === '24 skinned' && key === 'shallots') return quantity('24', 'củ', 'bóc vỏ');
  if (text === '24 skinned' && key === 'king prawns') return quantity('24', 'con', 'bóc vỏ');
  if (text === '24 skinned' && key === 'eggs') return quantity('chưa xác minh', '');
  if (text === '1 handfull') return quantity('1', 'nắm');
  if (text === '2 heads' && /^(pak|bok) choi$/.test(key)) return quantity('2', 'cây');
  if (text === '1 head chopped') return quantity('1', key === 'broccoli' ? 'bông' : 'bắp', 'cắt nhỏ');
  if (text === '1 whole' && key === 'garlic') return quantity('1', 'củ');
  if (text === '1 whole' && key === 'chicken') return quantity('1', 'con');
  if (text === '4 whole' && key === 'green pepper') return quantity('4', 'quả');
  if (text === '1 seperated' && key === 'egg') return quantity('1', 'quả', 'tách riêng lòng đỏ và lòng trắng');
  if (text === '1.5 tablespoons minced garlic') return quantity('1,5', 'muỗng canh', 'băm nhuyễn');
  if (text === '2 juice of 1, the other halved') return quantity('2', 'quả', 'một nửa lượng chanh vắt lấy nước, phần còn lại bổ đôi');
  if (text === '4 pounded to 1cm thickness') return quantity('4', 'miếng', 'dần mỏng còn 1 cm');
  if (text === '1 cut into 1/2-inch cubes') return quantity('1', 'quả', 'cắt khối cạnh khoảng 1,3 cm');
  if (text === '2kg cut into 3cm cubes') return quantity('2', 'kg', 'cắt khối cạnh 3 cm');
  if (text === '2kg cut cubes') return quantity('2', 'kg', 'cắt khối');
  if (text === '5 boneless' && key === 'chicken') return quantity('5', 'miếng', 'bỏ xương');
  if (text === '450 grams boneless skin') return quantity('450', 'g', 'bỏ xương');
  if (text === '1 red deseeded and finely sliced, to serve') return quantity('1', 'quả', 'chọn ớt đỏ, bỏ hạt và thái lát mỏng');
  if (text === '1 package thin') return quantity('1', 'gói', 'sợi nhỏ');
  if (text === '1/2 small pack') return quantity('1/2', 'gói nhỏ');
  if (text === '1/2 tablespoon thick') return quantity('1/2', 'muỗng canh', 'loại đặc');
  if (text === '1 small peeled and coarsely grated') return quantity('1', 'củ', 'cỡ nhỏ, gọt vỏ và bào sợi to');
  if (text === '1 tbsp palm or soft light') return quantity('1', 'muỗng canh', 'hoặc đường thốt nốt');
  if (text === '8-ounce sliced') return quantity('8', 'oz', 'thái lát');
  if (text === '1 (12 oz.)') return quantity('12', 'oz');
  if (text === '600g stewing cut into strips') return quantity('600', 'g', 'thịt hầm thái dải');
  if (text === '1 pot') return quantity('1', 'hộp');
  if (text === '1 red') return quantity('1', 'quả', 'loại đỏ');
  if (text === '2 ancho') return quantity('2', 'quả');
  if (text === '1 scoop') return quantity('1', 'muỗng');
  if (text === '230ml frying') return quantity('230', 'ml', 'để chiên');
  if (text === '450g waxy') return quantity('450', 'g', 'loại ít bột');
  if (text === '100g fine') return quantity('100', 'g', 'loại mịn');
  if (text === '2 small cut chunks') return quantity('2', 'quả', 'cỡ nhỏ, cắt miếng');
  if (text === '6 cut thick slices') return quantity('6', 'lát dày');
  const soaked = text.match(/^(\d+)g .*soaked overnight/);
  if (soaked) return quantity(soaked[1], 'g', 'ngâm nước qua đêm');
  const length = text.match(/^(\d+)cm (?:piece )?(piece|finely chopped)$/);
  if (length) return quantity(length[1], 'cm', length[2] === 'piece' ? '' : 'băm nhỏ');
  const pack = text.match(/^(?:1 \()?(\d+)\s*(g|ml|oz)\)? (can|pack|jar|tin)$/);
  if (pack) return quantity(pack[1], pack[2], pack[3] === 'pack' ? 'đóng gói' : pack[3] === 'jar' ? 'đóng lọ' : 'đóng hộp');
  const multiple = text.match(/^(\d+) x (\d+)(g|ml)(?: tins)?$/);
  if (multiple) return quantity(String(Number(multiple[1]) * Number(multiple[2])), multiple[3]);
  const metric = text.match(/^(\d+)g\/\d+(?:lb \d+ )?oz$/) || text.match(/^\d+oz\/(\d+)g$/);
  if (metric) return quantity(metric[1], 'g');
  const citrus = text.match(/^(juice of|(?:grated )?zest of|zest and juice of) (\d+(?:\/\d+)?)$/);
  if (citrus && /^(lime|lemon|orange)s?$/.test(key)) {
    const note = citrus[1] === 'juice of' ? 'lấy nước cốt' : citrus[1] === 'zest and juice of' ? 'lấy vỏ và nước cốt' : 'lấy vỏ';
    return quantity(citrus[2], 'quả', note);
  }
  if (text === 'pinch' || text === 'handful') return { ...base, amount: '1', unit: measureUnits[text] };
  const match = text.replace(/^(\d+)(?:-\s*| and )(\d+\/\d+)/, '$1 $2').match(/^(\d+ \d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[-\u2013]\s*\d+(?:[.,]\d+)?)?)\s*([\p{L} ]*)$/u);
  if (!match) return base;
  const [, amount, tail] = match;
  const [first, ...rest] = tail.split(' ');
  const unit = measureUnits[first] || '';
  const note = unit ? rest.join(' ') : tail;
  if (note && !prep[note]) return base;
  const suffix = note ? ', ' + prep[note] : '';
  return { ...base, name: name.endsWith(suffix) ? name : name + suffix, amount, unit };
}

export function unverifiedDuration(r: Recipe): boolean {
  return !r.isCustom && r.source?.catalog !== 'shared' && r.source?.provider === 'themealdb' && r.source.id !== '52810' && !publishedMeals[r.source.id || ''];
}

export function timeLabel(r: Recipe, en: boolean): string {
  if (unverifiedDuration(r)) return en ? 'Time unknown' : 'Chưa rõ thời gian';
  return (r.prepTimeMinutes + r.cookTimeMinutes) + (en ? ' min' : ' phút');
}

function correctTerms(text: string, english: string): string {
  const terms = [
    ['chicken leg', 'chân gà', 'đùi gà'], ['swede', 'thịt Thụy Điển', 'củ cải Thụy Điển'],
    ['date filing', 'hồ sơ chà là', 'nhân chà là'],
    ['lime', 'vôi', 'chanh xanh'], ['rocket', 'tên lửa', 'rau arugula'], ['grits', 'hạt sạn', 'bột ngô xay thô'],
    ['morning glory', 'vinh quang buổi sáng', 'rau muống'], ['pitted dates', 'ngày đọ sức', 'chà là bỏ hạt'],
    ['scotch bonnet', 'mũ scotch', 'ớt Scotch bonnet'], ['farfalle', 'sự xa vời', 'mì nơ farfalle'],
    ['bouquet garni', 'bó hoa trang trí', 'bó rau thơm'], ['ginger paste', 'dán gừng', 'gừng nghiền'],
  ];
  for (const [source, wrong, right] of terms) {
    if (english.toLowerCase().includes(source)) text = text.replace(new RegExp('(?<!\\p{L})' + wrong + '(?!\\p{L})', 'giu'), right);
  }
  return text.replace('rau arugula/rau arugula', 'rau arugula');
}

export function reviewMealDb(r: Recipe, measures?: string[]): Recipe {
  if (r.isCustom || r.source?.catalog === 'shared' || r.source?.provider !== 'themealdb' || r.source.id === '52810') return r;
  const id = r.source.id || '';
  const published = publishedMeals[id];
  const ingredients = r.ingredients.map((i, j) => reviewIngredient(i, measures?.[j] ?? (i.unit ? '' : i.amount)));
  applyPublishedIngredients(id, ingredients);
  const steps = r.steps.map(s => {
    const en = s.instructionEn || '';
    let instruction = correctTerms(s.instruction, en);
    if (id === '53450' && en.includes('add grits')) instruction = 'Đun sôi nước với muối, cho bột ngô xay thô vào. Hạ lửa, đậy nắp và thỉnh thoảng khuấy. Nấu khoảng 15 phút đến khi đạt độ sánh mong muốn. Để nguội rồi dùng.';
    if (id === '52920') instruction = instruction.replace('viên nước kho', 'viên nước dùng gà');
    if (id === '52904') instruction = instruction.replaceAll('củ cải', 'củ cần tây').replace('hẹ tây', 'hành tím').replace('Khuấy vỏ hương thảo', 'Cho hương thảo').replace('đổ hơn 200ml', 'thêm 200 ml');
    if (id === '53018') instruction = instruction.replace('2 tiếng rưỡi đến 3 giờ', '2,5-3 giờ').replace('chuyển sang màu mỡ', 'tiết mỡ').replace('lò nướng kiểu Hà Lan', 'nồi gang có nắp').replace('nước sốt thịt xông khói', 'mỡ thịt xông khói');
    if (id === '52914') instruction = instruction.replace('nước kho', 'nước dùng rau củ').replace(' (xem hình trên)', '').replace('đĩa gratin có dầu 1,5 lít', 'khay nướng dung tích một lít rưỡi đã phết dầu');
    if (id === '53342' && en.includes('1.5 hours')) instruction = 'Luộc túi bánh pudding trong 1,5 giờ.';
    instruction = instruction.replace(/(\d{2,3})\s*(?:độ\s*|[º°]\s*)?([CF])\b/g, (all, n, unit) =>
      new RegExp('\\b' + n + '\\s*(?:degrees?\\s*|[°º]\\s*)?' + unit + '(?:elsius|ahrenheit)?\\b', 'i').test(en) ? n + '°' + unit : all);
    const missing = en.match(/(\d{3})\s+degrees?(?!\s*(?:F|C|Fahrenheit|Celsius)\b)/i);
    if (missing && !instruction.includes('chưa ghi đơn vị')) {
      instruction = instruction.replace(missing[1] + ' độ', missing[1] + ' độ (nguồn chưa ghi đơn vị, cần xác minh trước khi dùng)');
    }
    if (missing) instruction = instruction.replace('ở nhiệt độ ' + missing[1] + ' độ', 'ở ' + missing[1] + ' độ')
      .replace('Cho vào lò nướng đã làm nóng trước', 'Làm nóng lò trước')
      .replace('bột đuôi hải ly', 'miếng bột đã tạo hình')
      .replace('rồi thả gà ra để chúng không dính vào nhau', 'và tách nhẹ các miếng gà để chúng không dính nhau');
    const instructionEn = missing && !en.includes('unit unspecified') ? en.replace(missing[0], missing[0] + ' (unit unspecified, verify before use)') : en;
    return { ...s, instruction, instructionEn };
  });
  const correctedTitle = correctTerms(r.title, r.titleEn || '');
  const title = reviewedTitles[id] || correctedTitle;
  const excerpt = ingredients.slice(0, 4).map(i => i.name.split(', ')[0]).join(', ');
  const description = /0 phút|Công thức rõ ràng|hoàn thành trong khoảng|phút cho \d+ người/.test(r.description)
    ? 'Nguyên liệu chính gồm ' + excerpt + '.'
    : correctTerms(r.description, r.descriptionEn || '');
  const descriptionEn = /Easy step-by-step instructions ready/i.test(r.descriptionEn || '')
    ? 'Main ingredients include ' + ingredients.slice(0, 4).map(i => i.nameEn || i.name).join(', ') + '.'
    : r.descriptionEn;
  // Zero is an unavailable duration, never a promise of instant cooking.
  const time = { prepTimeMinutes: published?.prep ?? 0, cookTimeMinutes: published?.cook ?? 0, servings: published?.servings ?? r.servings };
  return { ...r, ...time, title, ingredients, steps, description, descriptionEn };
}
