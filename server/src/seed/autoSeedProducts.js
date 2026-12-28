import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Category, Product, Variant, Stock } from '../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_IMAGES_DIR = path.resolve(__dirname, '../../../images');
const CLIENT_IMAGES_DIR = path.resolve(__dirname, '../../../client/public/images');

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const SUSPICIOUS_PATTERNS = [/artboard/i, /logo/i, /^g\.jpe?g$/i];

const DEFAULT_CATEGORIES = [
  'Namkeen', 'Sev', 'Gathiya', 'Bhujia', 'Mixture', 'Chivda',
  'Dal & Pulses', 'Peanuts', 'Farali', 'Sweets', 'Bakery', 'Gift Combos'
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatProductName = (filename) => {
  const base = filename
    .replace(/\.jpg\.jpeg$/i, '')
    .replace(/\.(jpe?g|png|webp)$/i, '');

  const spaced = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return spaced
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
};

const detectCategoryName = (name) => {
  const lower = name.toLowerCase();
  if (lower.includes('sev')) return 'Sev';
  if (lower.includes('gathiya')) return 'Gathiya';
  if (/(barfi|laddo|katri|jamun|paida|rasgulla)/.test(lower)) return 'Sweets';
  if (lower.includes('dal')) return 'Dal & Pulses';
  if (/(chiwada|chivda|chavnu)/.test(lower)) return 'Chivda';
  if (/(mix|bhel|muth|panjabi|lasan|khatu mithu)/.test(lower)) return 'Mixture';
  return 'Namkeen';
};

const getStandardPricing = (name, categoryName) => {
  const isDiet = name.toLowerCase().startsWith('diet') || name.toLowerCase().includes('multigrain');
  if (categoryName === 'Sweets') {
    return [
      { weight: 250, unit: 'g', suffix: '250', price: 180 },
      { weight: 500, unit: 'g', suffix: '500', price: 340 }
    ];
  }
  if (isDiet) {
    return [
      { weight: 200, unit: 'g', suffix: '200', price: 70 },
      { weight: 500, unit: 'g', suffix: '500', price: 160 }
    ];
  }
  return [
    { weight: 200, unit: 'g', suffix: '200', price: 50 },
    { weight: 500, unit: 'g', suffix: '500', price: 120 }
  ];
};

export const autoSeedProducts = async () => {
  let inserted = 0;
  let skipped = 0;
  let failed = 0;

  try {
    if (!fs.existsSync(ROOT_IMAGES_DIR)) {
      console.warn(`[AutoSeed] Images folder not found at ${ROOT_IMAGES_DIR}`);
      return { inserted, skipped, failed };
    }

    fs.mkdirSync(CLIENT_IMAGES_DIR, { recursive: true });

    // Ensure categories exist without deleting anything
    const categoryMap = new Map();
    for (const catName of DEFAULT_CATEGORIES) {
      let cat = await Category.findOne({ categoryName: catName });
      if (!cat) {
        cat = await Category.create({ categoryName: catName });
      }
      categoryMap.set(catName, cat._id);
    }

    const files = fs.readdirSync(ROOT_IMAGES_DIR);

    for (const file of files) {
      const filePath = path.join(ROOT_IMAGES_DIR, file);
      const ext = path.extname(file).toLowerCase();

      if (SUSPICIOUS_PATTERNS.some((re) => re.test(file))) {
        console.log(`[AutoSeed] Skipped suspicious/non-product image: ${file}`);
        skipped++;
        continue;
      }

      if (!ALLOWED_EXTENSIONS.has(ext)) {
        console.warn(`[AutoSeed] Failed ${file}: unsupported file extension`);
        failed++;
        continue;
      }

      try {
        const stat = fs.statSync(filePath);
        if (!stat.isFile() || stat.size === 0) {
          console.warn(`[AutoSeed] Failed ${file}: empty or invalid file`);
          failed++;
          continue;
        }

        const productName = formatProductName(file);
        const existing = await Product.findOne({
          productName: { $regex: new RegExp(`^${escapeRegex(productName)}$`, 'i') }
        });

        if (existing) {
          skipped++;
          continue;
        }

        // Copy image to client/public/images so it is served cleanly
        const destPath = path.join(CLIENT_IMAGES_DIR, file);
        if (!fs.existsSync(destPath)) {
          fs.copyFileSync(filePath, destPath);
        }

        const categoryName = detectCategoryName(productName);
        const categoryId = categoryMap.get(categoryName) || categoryMap.get('Namkeen');
        const isDiet = productName.toLowerCase().startsWith('diet') || productName.toLowerCase().includes('multigrain');

        const product = await Product.create({
          categoryId,
          productName,
          description: `Freshly prepared ${productName} made with authentic Rameshwar Namkeen spices and quality ingredients.`,
          ingredients: categoryName === 'Sweets'
            ? 'Sugar, ghee, milk solids, dry fruits, cardamom'
            : 'Gram flour, edible oil, authentic spices, salt',
          productImages: [`/images/${file}`],
          productRange: isDiet ? 'diet' : 'regular',
          isActive: true
        });

        const variantSizes = getStandardPricing(productName, categoryName);
        const skuBase = productName.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').substring(0, 12);

        for (const size of variantSizes) {
          const sku = `${skuBase}-${size.suffix}-${String(product._id).slice(-4).toUpperCase()}`;
          const variant = await Variant.create({
            productId: product._id,
            weight: size.weight,
            unit: size.unit,
            displayName: `${productName} - ${size.weight}${size.unit}`,
            sellingPrice: size.price,
            wholesalePrice: Math.floor(size.price * 0.8),
            sku,
            isActive: true
          });

          await Stock.create({
            variantId: variant._id,
            availableQuantity: 50,
            reservedQuantity: 0,
            lowStockThreshold: 10
          });
        }

        inserted++;
      } catch (err) {
        console.warn(`[AutoSeed] Failed ${file}: ${err.message}`);
        failed++;
      }
    }

    console.log(`[AutoSeed] Summary: ${inserted} inserted, ${skipped} skipped, ${failed} failed.`);
  } catch (err) {
    console.error(`[AutoSeed] Unexpected error (server will continue): ${err.message}`);
  }

  return { inserted, skipped, failed };
};
