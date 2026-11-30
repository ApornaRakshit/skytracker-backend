import 'dotenv/config';
import db from '../config/database.js';
import { DEFAULT_HOMEPAGE_SETTINGS } from '../routes/homepage.routes.js';

async function run() {
  // 1. Seed header navigation items if none exist
  const [hdr] = await db.execute(
    "SELECT id FROM navigation_items WHERE menu_location = 'header'"
  );
  if (hdr.length === 0) {
    const items = [
      ['Home', '/', 'header', '_self', 1],
      ['About Us', '/about', 'header', '_self', 2],
      ['Clients', '/clients', 'header', '_self', 3],
      ['Webmail', 'https://webmail.skytrackerbd.biz', 'header', '_blank', 4],
      ['Contact', '/contact', 'header', '_self', 5]
    ];
    for (const it of items) {
      await db.execute(
        'INSERT INTO navigation_items (label, url, menu_location, target, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)',
        it
      );
    }
    console.log('Seeded 5 header navigation items.');
  } else {
    console.log('Header navigation items already exist:', hdr.length);
  }

  // 2. Ensure homepage setting exists in site_settings (without overwriting custom values if already set)
  const [rows] = await db.execute(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'homepage' LIMIT 1"
  );
  if (!rows.length) {
    await db.execute(
      `INSERT INTO site_settings (setting_key, setting_group, setting_value)
       VALUES ('homepage', 'homepage', ?)`,
      [JSON.stringify(DEFAULT_HOMEPAGE_SETTINGS)]
    );
    console.log('Seeded default homepage settings.');
  } else {
    const data =
      typeof rows[0].setting_value === 'string'
        ? JSON.parse(rows[0].setting_value)
        : rows[0].setting_value;
    if (data?.skyline?.image_url?.includes('Skytracker_Red_Marker_Logo')) {
      data.skyline.image_url = '/assets/homepage-defaults/footer-skyline.png';
      data.skyline.height = 110;
      if (!data.hero?.background_image) {
        data.hero = {
          ...(data.hero || {}),
          background_image: '/assets/homepage-defaults/hero-background.png'
        };
      }
      await db.execute("UPDATE site_settings SET setting_value = ? WHERE setting_key = 'homepage'", [
        JSON.stringify(data)
      ]);
      console.log('Replaced old skyline logo with /assets/homepage-defaults/footer-skyline.png');
    } else {
      console.log('Homepage settings already exist in site_settings.');
    }
  }

  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
