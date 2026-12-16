// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_settings_and_default_category.sql';
import m0002 from './0002_sync.sql';
import m0003 from './0003_balance_anchor.sql';
import m0004 from './0004_payment_method.sql';
import m0005 from './0005_review_rules.sql';
import m0006 from './0006_rule_key_index.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006
    }
  }
  