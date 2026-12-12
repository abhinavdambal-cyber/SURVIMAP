const { createClient } = require('@supabase/supabase-js');

const PLACEHOLDER_PATTERNS = [
  'your-project',
  'your-supabase',
  'your-service-role',
  'example.com',
  'placeholder',
  'changeme',
];

let supabaseInstance = null;

/**
 * Checks whether a value looks like an unedited template placeholder.
 * @param {string} value
 * @returns {boolean}
 */
function isPlaceholder(value) {
  const lower = value.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

/**
 * Validates required Supabase environment variables without ever logging secret values.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {{ supabaseUrl: string, serviceRoleKey: string }}
 */
function validateSupabaseEnv(env = process.env) {
  const rawUrl = typeof env.SUPABASE_URL === 'string' ? env.SUPABASE_URL.trim() : '';
  const rawKey =
    typeof env.SUPABASE_SERVICE_ROLE_KEY === 'string'
      ? env.SUPABASE_SERVICE_ROLE_KEY.trim()
      : '';

  const errors = [];

  if (!rawUrl) {
    errors.push('SUPABASE_URL is missing. Set it in backend/.env to your HTTPS Supabase project URL.');
  } else if (isPlaceholder(rawUrl)) {
    errors.push('SUPABASE_URL is still set to a placeholder value. Provide your actual Supabase project URL.');
  } else {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      errors.push('SUPABASE_URL is not a valid URL.');
    }

    if (parsed) {
      if (parsed.protocol !== 'https:') {
        errors.push('SUPABASE_URL must use the HTTPS protocol (e.g., https://<project-ref>.supabase.co).');
      } else if (!/^[a-z0-9][a-z0-9-]*\.supabase\.(co|in)$/i.test(parsed.hostname)) {
        errors.push(
          'SUPABASE_URL must be a valid Supabase project URL ending in .supabase.co or .supabase.in.'
        );
      }
    }
  }

  if (!rawKey) {
    errors.push(
      'SUPABASE_SERVICE_ROLE_KEY is missing. Set it in backend/.env from Supabase Project Settings -> API.'
    );
  } else if (isPlaceholder(rawKey)) {
    errors.push(
      'SUPABASE_SERVICE_ROLE_KEY is still set to a placeholder value. Provide your actual Supabase service role key.'
    );
  } else {
    const isJwtFormat = rawKey.split('.').length === 3 && rawKey.length >= 30;
    const isSecretKeyFormat = rawKey.startsWith('sb_secret_') && rawKey.length >= 24;

    if (!isJwtFormat && !isSecretKeyFormat) {
      errors.push(
        'SUPABASE_SERVICE_ROLE_KEY format appears invalid. Expected a valid Supabase service role JWT or sb_secret_ key.'
      );
    }
  }

  if (errors.length > 0) {
    const error = new Error(`Invalid Supabase configuration:\n- ${errors.join('\n- ')}`);
    error.code = 'ENV_CONFIG_ERROR';
    throw error;
  }

  return {
    supabaseUrl: rawUrl.replace(/\/+$/, ''),
    serviceRoleKey: rawKey,
  };
}

/**
 * Creates a configured Supabase server-side client.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 */
function createSupabaseClient(env = process.env) {
  const { supabaseUrl, serviceRoleKey } = validateSupabaseEnv(env);

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Returns the singleton Supabase client instance, initializing it if needed.
 */
function getSupabase() {
  if (!supabaseInstance) {
    supabaseInstance = createSupabaseClient(process.env);
  }
  return supabaseInstance;
}

/**
 * Resets the cached Supabase client instance (primarily for testing).
 */
function resetSupabaseClient() {
  supabaseInstance = null;
}

/**
 * Overrides the cached Supabase client instance (for automated testing only).
 * @param {object} client
 */
function setSupabaseClient(client) {
  supabaseInstance = client;
}

/**
 * Performs a lightweight connectivity check against Supabase without exposing secrets.
 * @returns {Promise<{ connected: boolean, reason?: string }>}
 */
async function checkSupabaseConnection() {
  try {
    const client = getSupabase();
    const { error } = await client.from('shelters').select('id', { count: 'exact', head: true });

    if (error) {
      // Distinguish schema/table missing from network/auth failure without leaking details.
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return {
          connected: true,
          schemaReady: false,
          reason: 'Connected to Supabase, but required database tables have not been migrated yet.',
        };
      }
      if (error.message && /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(error.message)) {
        return {
          connected: false,
          schemaReady: false,
          reason: 'Unable to reach Supabase host.',
        };
      }
      return {
        connected: false,
        schemaReady: false,
        reason: 'Supabase authentication or query check failed.',
      };
    }

    return {
      connected: true,
      schemaReady: true,
    };
  } catch (err) {
    return {
      connected: false,
      schemaReady: false,
      reason: err.code === 'ENV_CONFIG_ERROR' ? 'Supabase environment variables are invalid.' : 'Database connection check failed.',
    };
  }
}

module.exports = {
  validateSupabaseEnv,
  createSupabaseClient,
  getSupabase,
  resetSupabaseClient,
  setSupabaseClient,
  checkSupabaseConnection,
};
