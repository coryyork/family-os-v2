import { encryptToken, decryptToken } from './token-encryption';

const PIPEFY_GRAPHQL_ENDPOINT = 'https://api.pipefy.com/graphql';

export interface PipefyPipe {
  id: string;
  name: string;
  cards_count?: number;
}

export interface PipefyCard {
  id: string;
  title: string;
  current_phase: {
    id: string;
    name: string;
  };
  done: boolean;
  due_date: string | null;
  fields: {
    name: string;
    value: string | null;
  }[];
  created_at: string;
  updated_at: string;
}

export interface PipefyUser {
  id: string;
  name: string;
  email: string;
}

export interface PipefyField {
  id: string;
  label: string;
  type: string;
  description?: string;
  required?: boolean;
  options?: string[];
}

export class PipefyService {
  private apiToken: string;

  constructor(apiToken: string) {
    this.apiToken = apiToken;
  }

  static fromEncryptedToken(encryptedToken: string): PipefyService {
    const decryptedToken = decryptToken(encryptedToken);
    return new PipefyService(decryptedToken);
  }

  static encryptApiToken(plainToken: string): string {
    return encryptToken(plainToken);
  }

  private async graphqlRequest<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const response = await fetch(PIPEFY_GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Pipefy API error: ${response.status} ${errorText}`);
    }

    const result = await response.json() as { data?: T; errors?: { message: string }[] };
    
    if (result.errors && result.errors.length > 0) {
      throw new Error(`Pipefy GraphQL error: ${result.errors.map(e => e.message).join(', ')}`);
    }

    if (!result.data) {
      throw new Error('No data returned from Pipefy API');
    }

    return result.data;
  }

  async testConnection(): Promise<{ success: boolean; user?: PipefyUser; error?: string }> {
    try {
      const query = `
        query {
          me {
            id
            name
            email
          }
        }
      `;

      const data = await this.graphqlRequest<{ me: PipefyUser }>(query);
      return { success: true, user: data.me };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  async listOrganizations(): Promise<{ id: string; name: string }[]> {
    const query = `
      query {
        organizations {
          id
          name
        }
      }
    `;

    const data = await this.graphqlRequest<{ organizations: { id: string; name: string }[] }>(query);
    return data.organizations || [];
  }

  async listPipes(): Promise<PipefyPipe[]> {
    // First try using the root-level pipes query with IDs from organizations
    const orgs = await this.listOrganizations();
    
    if (orgs.length === 0) {
      return [];
    }

    // Fetch pipes from all organizations
    const allPipes: PipefyPipe[] = [];
    
    for (const org of orgs) {
      const query = `
        query GetOrgPipes($orgId: ID!) {
          organization(id: $orgId) {
            pipes {
              id
              name
              cards_count
            }
          }
        }
      `;

      try {
        const data = await this.graphqlRequest<{ organization: { pipes: PipefyPipe[] } }>(query, { orgId: org.id });
        if (data.organization?.pipes) {
          allPipes.push(...data.organization.pipes);
        }
      } catch (error) {
        console.error(`Error fetching pipes for org ${org.id}:`, error);
      }
    }
    
    return allPipes;
  }

  async getPipeCards(pipeId: string, limit: number = 50): Promise<PipefyCard[]> {
    const query = `
      query GetPipeCards($pipeId: ID!, $first: Int) {
        allCards(pipeId: $pipeId, first: $first) {
          edges {
            node {
              id
              title
              current_phase {
                id
                name
              }
              done
              due_date
              fields {
                name
                value
              }
              created_at
              updated_at
            }
          }
        }
      }
    `;

    const data = await this.graphqlRequest<{ 
      allCards: { 
        edges: { node: PipefyCard }[] 
      } 
    }>(query, { pipeId, first: limit });

    return data.allCards.edges.map(edge => edge.node);
  }

  async getPipePhases(pipeId: string): Promise<{ id: string; name: string }[]> {
    const query = `
      query GetPipePhases($pipeId: ID!) {
        pipe(id: $pipeId) {
          phases {
            id
            name
          }
        }
      }
    `;

    const data = await this.graphqlRequest<{ 
      pipe: { 
        phases: { id: string; name: string }[] 
      } 
    }>(query, { pipeId });

    return data.pipe.phases || [];
  }

  async getPipeFields(pipeId: string): Promise<PipefyField[]> {
    const query = `
      query GetPipeFields($pipeId: ID!) {
        pipe(id: $pipeId) {
          start_form_fields {
            id
            label
            type
            description
            required
            options
          }
          phases {
            fields {
              id
              label
              type
              description
              required
              options
            }
          }
        }
      }
    `;

    const data = await this.graphqlRequest<{ 
      pipe: { 
        start_form_fields: PipefyField[];
        phases: { fields: PipefyField[] }[];
      } 
    }>(query, { pipeId });

    // Combine start form fields and all phase fields, deduplicating by ID
    const fieldsMap = new Map<string, PipefyField>();
    
    // Add start form fields
    if (data.pipe.start_form_fields) {
      for (const field of data.pipe.start_form_fields) {
        fieldsMap.set(field.id, field);
      }
    }
    
    // Add phase fields
    if (data.pipe.phases) {
      for (const phase of data.pipe.phases) {
        if (phase.fields) {
          for (const field of phase.fields) {
            if (!fieldsMap.has(field.id)) {
              fieldsMap.set(field.id, field);
            }
          }
        }
      }
    }

    return Array.from(fieldsMap.values());
  }
}
