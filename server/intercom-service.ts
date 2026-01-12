import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.OAUTH_TOKEN_ENCRYPTION_KEY || 
  crypto.createHash('sha256').update('default-intercom-key').digest();

function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(encryptedText: string): string {
  const parts = encryptedText.split(':');
  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = parts[1];
  const decipher = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export interface IntercomCompany {
  id: string;
  company_id: string;
  name: string;
  created_at: number;
  updated_at: number;
  last_request_at?: number;
  remote_created_at?: number;
  monthly_spend?: number;
  session_count?: number;
  user_count?: number;
  size?: number;
  website?: string;
  industry?: string;
  plan?: { name: string };
  custom_attributes?: Record<string, any>;
}

export interface IntercomField {
  key: string;
  label: string;
  type: string;
}

export interface IntercomUser {
  id: string;
  email: string;
  name: string;
}

export class IntercomService {
  private accessToken: string;
  private baseUrl = 'https://api.intercom.io';

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  static encryptToken(token: string): string {
    return encrypt(token);
  }

  static fromEncryptedToken(encryptedToken: string): IntercomService {
    console.log('OAUTH_TOKEN_ENCRYPTION_KEY not set, using derived key. For production, set a secure random key.');
    const token = decrypt(encryptedToken);
    return new IntercomService(token);
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Intercom-Version': '2.11',
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Intercom API error: ${response.status} - ${errorText}`);
    }

    return response.json();
  }

  async testConnection(): Promise<{ success: boolean; workspace?: { id: string; name: string }; error?: string }> {
    try {
      const me = await this.request<{ app: { id_code: string; name: string } }>('/me');
      return {
        success: true,
        workspace: {
          id: me.app.id_code,
          name: me.app.name,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async getCompanies(limit?: number): Promise<IntercomCompany[]> {
    const companies: IntercomCompany[] = [];
    let hasMore = true;
    let startingAfter: string | undefined;
    const safetyLimit = 50000; // Safety limit to prevent infinite loops

    console.log(`Intercom sync: Starting to fetch companies${limit ? ` (limit: ${limit})` : ' (no limit)'}`);

    while (hasMore && (!limit || companies.length < limit) && companies.length < safetyLimit) {
      const pageSize = limit ? Math.min(60, limit - companies.length) : 60; // Intercom max is 60 per page
      let url = `/companies?per_page=${pageSize}`;
      
      if (startingAfter) {
        url += `&starting_after=${startingAfter}`;
      }

      const response = await this.request<{
        data: IntercomCompany[];
        pages?: { next?: { starting_after?: string } };
      }>(url);

      companies.push(...response.data);
      console.log(`Intercom sync: Fetched ${companies.length} companies so far`);

      if (response.pages?.next?.starting_after && (!limit || companies.length < limit)) {
        startingAfter = response.pages.next.starting_after;
        // Rate limit protection
        await new Promise(resolve => setTimeout(resolve, 100));
      } else {
        hasMore = false;
      }
    }

    console.log(`Intercom sync: Fetched ${companies.length} total companies`);
    return limit ? companies.slice(0, limit) : companies;
  }

  getStandardFields(): IntercomField[] {
    return [
      { key: 'name', label: 'Company Name', type: 'string' },
      { key: 'company_id', label: 'Company ID', type: 'string' },
      { key: 'website', label: 'Website', type: 'string' },
      { key: 'industry', label: 'Industry', type: 'string' },
      { key: 'size', label: 'Company Size', type: 'number' },
      { key: 'monthly_spend', label: 'Monthly Spend', type: 'number' },
      { key: 'session_count', label: 'Session Count', type: 'number' },
      { key: 'user_count', label: 'User Count', type: 'number' },
      { key: 'plan.name', label: 'Plan Name', type: 'string' },
      { key: 'last_request_at', label: 'Company Last Seen', type: 'date' },
      { key: 'created_at', label: 'Created At (Intercom)', type: 'date' },
      { key: 'updated_at', label: 'Updated At', type: 'date' },
      { key: 'remote_created_at', label: 'Created At (Original)', type: 'date' },
    ];
  }

  async getCustomAttributes(): Promise<IntercomField[]> {
    // Fetch a sample company to discover custom attributes
    try {
      const response = await this.request<{ data: IntercomCompany[] }>('/companies?per_page=1');
      if (response.data.length > 0 && response.data[0].custom_attributes) {
        return Object.entries(response.data[0].custom_attributes).map(([key, value]) => ({
          key: `custom_attributes.${key}`,
          label: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          type: typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'string',
        }));
      }
    } catch (error) {
      console.error('Error fetching custom attributes:', error);
    }
    return [];
  }

  async getAllFields(): Promise<IntercomField[]> {
    const standardFields = this.getStandardFields();
    const customFields = await this.getCustomAttributes();
    return [...standardFields, ...customFields];
  }

  getFieldValue(company: IntercomCompany, fieldKey: string): any {
    const keys = fieldKey.split('.');
    let value: any = company;
    
    for (const key of keys) {
      if (value === null || value === undefined) return undefined;
      value = value[key];
    }
    
    return value;
  }
}
