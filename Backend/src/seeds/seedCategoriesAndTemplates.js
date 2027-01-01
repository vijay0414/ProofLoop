import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ServiceCategory, ServiceTemplate, User } from '../models/index.js';
import { slugifyCategoryName } from '../models/ServiceCategory.js';
import { CORE_CATEGORIES, CORE_TEMPLATES } from './seedDefinitions.js';

async function seed() {
  const connected = await connectDatabase();
  if (!connected) {
    console.error('[seed] Cannot seed: MONGODB_URI is not configured or connection failed.');
    process.exit(1);
  }

  try {
    const adminUser = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
    if (!adminUser) {
      console.error(
        '[seed] No admin user found. Register an admin via POST /api/auth/register before seeding categories and templates.'
      );
      process.exitCode = 1;
      return;
    }

    const categoryMap = new Map();

    for (const catDef of CORE_CATEGORIES) {
      const category = await ServiceCategory.findOneAndUpdate(
        { name: catDef.name },
        {
          $setOnInsert: {
            ...catDef,
            slug: catDef.slug || slugifyCategoryName(catDef.name),
            createdBy: adminUser._id,
          },
        },
        { upsert: true, new: true }
      );
      if (!category.slug) {
        await category.save(); // triggers pre-validate slug generation
      }
      categoryMap.set(catDef.name, category);
      console.info(`[seed] Category ready: ${category.name} (${category.slug})`);
    }

    for (const tplDef of CORE_TEMPLATES) {
      const category = categoryMap.get(tplDef.categoryName);
      if (!category) continue;

      const template = await ServiceTemplate.findOneAndUpdate(
        {
          categoryId: category._id,
          name: tplDef.name,
          version: tplDef.version,
        },
        {
          $setOnInsert: {
            categoryId: category._id,
            name: tplDef.name,
            description: tplDef.description,
            version: tplDef.version,
            checklistItems: tplDef.checklistItems,
            evidenceRules: tplDef.evidenceRules,
            status: tplDef.status,
            createdBy: adminUser._id,
          },
        },
        { upsert: true, new: true }
      );
      console.info(
        `[seed] Template ready: ${template.name} v${template.version} (${template.checklistItems.length} checklist items)`
      );
    }

    console.info('[seed] Categories and dynamic templates seeded successfully.');
  } finally {
    await disconnectDatabase();
  }
}

seed().catch((error) => {
  console.error('[seed] Seed failed:', error);
  process.exit(1);
});
