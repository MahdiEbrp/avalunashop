-- Structured sock spec presets, seeded into the existing attribute system.
--
-- جنس، نوع ساق، ضخامت، مناسب فصل، سایز پا، روش شستشو، کشور مبدأ،
-- اصالت و گارانتی and friends as global AttributeDefinition rows with
-- their options and «مشخصات فنی» groups, so the product form's specs step
-- offers them ready to fill (one tap per value) and the PDP renders the
-- filled ones with icons. No new tables or columns: values live in
-- ProductAttributeValue exactly like hand-made attributes.
--
-- Compatibility, deliberately:
--   * additive only -- INSERTs into tables/columns the previous release
--     already has (guarded below for a database that has not seen
--     attribute groups / isGlobal yet, in which case this is a no-op and
--     the specs step's one-tap preset creation covers the gap);
--   * never required (isRequired = FALSE), so no existing published
--     product suddenly fails the publish gate for a spec it predates;
--   * ON CONFLICT DO NOTHING everywhere, and a definition whose NAME the
--     operator already created by hand is left alone (no second «جنس»):
--     re-running on every deploy must not overwrite operator edits.
--     The flip side, stated plainly: deleting a preset definition in the
--     admin brings it back on the next deploy -- deactivate it instead.
--   * options are only added to the seeded definition (matched by key);
--     a hand-made same-name definition keeps its own option list.
--
-- Source of truth for the catalog is src/lib/spec-presets.ts; the seed
-- test executes this file on PGlite and pins keys/names/options to it.

DO $$
BEGIN
    IF to_regclass('"AttributeDefinition"') IS NULL
       OR to_regclass('"AttributeOption"') IS NULL
       OR to_regclass('"AttributeGroup"') IS NULL THEN
        RAISE NOTICE 'Attribute tables do not exist yet; skipping sock spec presets.';
        RETURN;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_name = 'AttributeDefinition' AND column_name = 'isGlobal'
    ) OR NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_name = 'AttributeDefinition' AND column_name = 'groupId'
    ) THEN
        RAISE NOTICE 'AttributeDefinition.isGlobal/groupId missing; skipping sock spec presets.';
        RETURN;
    END IF;

    INSERT INTO "AttributeGroup" ("id", "name", "sortOrder", "isActive", "createdAt", "updatedAt")
    VALUES ('specgroup_general', 'مشخصات کلی', 0, TRUE, NOW(), NOW())
    ON CONFLICT ("name") DO NOTHING;

    INSERT INTO "AttributeGroup" ("id", "name", "sortOrder", "isActive", "createdAt", "updatedAt")
    VALUES ('specgroup_care', 'نگهداری و شستشو', 10, TRUE, NOW(), NOW())
    ON CONFLICT ("name") DO NOTHING;

    INSERT INTO "AttributeGroup" ("id", "name", "sortOrder", "isActive", "createdAt", "updatedAt")
    VALUES ('specgroup_authenticity', 'اصالت و گارانتی', 20, TRUE, NOW(), NOW())
    ON CONFLICT ("name") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_material', 'جنس', 'material', 'MULTI_SELECT'::"AttributeType",
           NULL, TRUE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'material' OR "name" = 'جنس'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_0', d."id", 'پنبه', 'پنبه', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_1', d."id", 'پلی‌استر', 'پلی‌استر', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_2', d."id", 'نایلون', 'نایلون', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_3', d."id", 'پشم', 'پشم', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_4', d."id", 'بامبو', 'بامبو', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_5', d."id", 'اسپندکس (الاستین)', 'اسپندکس (الاستین)', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_6', d."id", 'ویسکوز', 'ویسکوز', NULL, 6
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_7', d."id", 'اکریلیک', 'اکریلیک', NULL, 7
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_8', d."id", 'میکروفایبر', 'میکروفایبر', NULL, 8
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_material_9', d."id", 'ترکیبی', 'ترکیبی', NULL, 9
      FROM "AttributeDefinition" d
     WHERE d."key" = 'material'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_leg_type', 'نوع ساق', 'leg_type', 'SINGLE_SELECT'::"AttributeType",
           NULL, TRUE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'leg_type' OR "name" = 'نوع ساق'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_0', d."id", 'کالج (بدون ساق)', 'کالج (بدون ساق)', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_1', d."id", 'مچی', 'مچی', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_2', d."id", 'ساق کوتاه', 'ساق کوتاه', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_3', d."id", 'نیم‌ساق', 'نیم‌ساق', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_4', d."id", 'ساق بلند', 'ساق بلند', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_leg_type_5', d."id", 'بالای زانو', 'بالای زانو', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'leg_type'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_thickness', 'ضخامت', 'thickness', 'SINGLE_SELECT'::"AttributeType",
           NULL, TRUE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'thickness' OR "name" = 'ضخامت'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_thickness_0', d."id", 'نازک', 'نازک', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'thickness'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_thickness_1', d."id", 'متوسط', 'متوسط', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'thickness'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_thickness_2', d."id", 'ضخیم', 'ضخیم', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'thickness'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_thickness_3', d."id", 'حوله‌ای (خیلی ضخیم)', 'حوله‌ای (خیلی ضخیم)', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'thickness'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_season', 'مناسب فصل', 'season', 'MULTI_SELECT'::"AttributeType",
           NULL, TRUE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'season' OR "name" = 'مناسب فصل'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_season_0', d."id", 'بهار', 'بهار', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'season'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_season_1', d."id", 'تابستان', 'تابستان', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'season'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_season_2', d."id", 'پاییز', 'پاییز', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'season'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_season_3', d."id", 'زمستان', 'زمستان', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'season'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_season_4', d."id", 'چهارفصل', 'چهارفصل', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'season'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_foot_size', 'سایز پا', 'foot_size', 'SINGLE_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'foot_size' OR "name" = 'سایز پا'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_foot_size_0', d."id", '۳۵ تا ۳۸', '۳۵ تا ۳۸', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'foot_size'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_foot_size_1', d."id", '۳۸ تا ۴۱', '۳۸ تا ۴۱', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'foot_size'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_foot_size_2', d."id", '۴۱ تا ۴۴', '۴۱ تا ۴۴', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'foot_size'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_foot_size_3', d."id", '۴۴ تا ۴۷', '۴۴ تا ۴۷', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'foot_size'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_foot_size_4', d."id", 'فری‌سایز', 'فری‌سایز', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'foot_size'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_audience', 'مناسب برای', 'audience', 'SINGLE_SELECT'::"AttributeType",
           NULL, TRUE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'audience' OR "name" = 'مناسب برای'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_audience_0', d."id", 'زنانه', 'زنانه', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'audience'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_audience_1', d."id", 'مردانه', 'مردانه', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'audience'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_audience_2', d."id", 'یونیسکس', 'یونیسکس', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'audience'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_audience_3', d."id", 'بچگانه', 'بچگانه', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'audience'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_usage', 'کاربرد', 'usage', 'MULTI_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'usage' OR "name" = 'کاربرد'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_0', d."id", 'روزمره', 'روزمره', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_1', d."id", 'ورزشی', 'ورزشی', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_2', d."id", 'رسمی', 'رسمی', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_3', d."id", 'مجلسی', 'مجلسی', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_4', d."id", 'طبی (فشاری)', 'طبی (فشاری)', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_usage_5', d."id", 'کوهنوردی', 'کوهنوردی', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'usage'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_pattern', 'طرح', 'pattern', 'SINGLE_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'pattern' OR "name" = 'طرح'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_0', d."id", 'ساده', 'ساده', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_1', d."id", 'راه‌راه', 'راه‌راه', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_2', d."id", 'خال‌خال', 'خال‌خال', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_3', d."id", 'چهارخانه', 'چهارخانه', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_4', d."id", 'طرح‌دار', 'طرح‌دار', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_pattern_5', d."id", 'لوگودار', 'لوگودار', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'pattern'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_features', 'ویژگی‌ها', 'features', 'MULTI_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'features' OR "name" = 'ویژگی‌ها'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_0', d."id", 'پاشنه تقویت‌شده', 'پاشنه تقویت‌شده', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_1', d."id", 'پنجه بدون درز', 'پنجه بدون درز', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_2', d."id", 'کش ضدلغزش', 'کش ضدلغزش', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_3', d."id", 'تنفس‌پذیر', 'تنفس‌پذیر', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_4', d."id", 'ضدبو', 'ضدبو', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_5', d."id", 'ضدتعریق', 'ضدتعریق', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_6', d."id", 'کفی حوله‌ای', 'کفی حوله‌ای', NULL, 6
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_features_7', d."id", 'حمایت قوس پا', 'حمایت قوس پا', NULL, 7
      FROM "AttributeDefinition" d
     WHERE d."key" = 'features'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_pack_count', 'تعداد در بسته', 'pack_count', 'NUMBER'::"AttributeType",
           'جفت', FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'مشخصات کلی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'pack_count' OR "name" = 'تعداد در بسته'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_washing', 'روش شستشو', 'washing', 'MULTI_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'نگهداری و شستشو'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'washing' OR "name" = 'روش شستشو'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_0', d."id", 'شستشو با ماشین لباسشویی', 'شستشو با ماشین لباسشویی', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_1', d."id", 'شستشو با دست', 'شستشو با دست', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_2', d."id", 'آب سرد', 'آب سرد', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_3', d."id", 'آب ولرم', 'آب ولرم', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_4', d."id", 'بدون سفیدکننده', 'بدون سفیدکننده', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_5', d."id", 'خشک‌کردن در سایه', 'خشک‌کردن در سایه', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_washing_6', d."id", 'پشت‌ورو شسته شود', 'پشت‌ورو شسته شود', NULL, 6
      FROM "AttributeDefinition" d
     WHERE d."key" = 'washing'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_origin_country', 'کشور مبدأ', 'origin_country', 'SINGLE_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'اصالت و گارانتی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'origin_country' OR "name" = 'کشور مبدأ'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_0', d."id", 'ایران', 'ایران', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_1', d."id", 'ترکیه', 'ترکیه', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_2', d."id", 'چین', 'چین', NULL, 2
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_3', d."id", 'ویتنام', 'ویتنام', NULL, 3
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_4', d."id", 'پاکستان', 'پاکستان', NULL, 4
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_5', d."id", 'هند', 'هند', NULL, 5
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_6', d."id", 'کره جنوبی', 'کره جنوبی', NULL, 6
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_origin_country_7', d."id", 'سایر', 'سایر', NULL, 7
      FROM "AttributeDefinition" d
     WHERE d."key" = 'origin_country'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeDefinition"
        ("id", "name", "key", "type", "unit", "isFilterable", "isRequired",
         "isActive", "showOnProductPage", "isGlobal", "groupId", "createdAt", "updatedAt")
    SELECT 'specpreset_authenticity', 'اصالت و گارانتی', 'authenticity', 'SINGLE_SELECT'::"AttributeType",
           NULL, FALSE, FALSE, TRUE, TRUE, TRUE,
           (SELECT "id" FROM "AttributeGroup" WHERE "name" = 'اصالت و گارانتی'),
           NOW(), NOW()
     WHERE NOT EXISTS (
               SELECT 1 FROM "AttributeDefinition"
                WHERE "key" = 'authenticity' OR "name" = 'اصالت و گارانتی'
           )
    ON CONFLICT ("key") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_authenticity_0', d."id", 'اصل با گارانتی اصالت و سلامت فیزیکی کالا', 'اصل با گارانتی اصالت و سلامت فیزیکی کالا', NULL, 0
      FROM "AttributeDefinition" d
     WHERE d."key" = 'authenticity'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

    INSERT INTO "AttributeOption" ("id", "definitionId", "label", "value", "colorCode", "sortOrder")
    SELECT 'specpreset_authenticity_1', d."id", 'اصل بدون گارانتی', 'اصل بدون گارانتی', NULL, 1
      FROM "AttributeDefinition" d
     WHERE d."key" = 'authenticity'
    ON CONFLICT ("definitionId", "value") DO NOTHING;

END $$;
