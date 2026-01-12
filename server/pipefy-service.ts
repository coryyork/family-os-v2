import { encryptToken, decryptToken } from './token-encryption';

const PIPEFY_GRAPHQL_ENDPOINT = 'https://api.pipefy.com/graphql';

export interface PipefyPipe {
  id: string;
  name: string;
  icon: string;
  members_count: number;
  cards_count: number;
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
        me {
          organizations {
            id
            name
          }
        }
      }
    `;

    const data = await this.graphqlRequest<{ me: { organizations: { id: string; name: string }[] } }>(query);
    return data.me.organizations || [];
  }

  async listPipes(): Promise<PipefyPipe[]> {
    // First get the user's organizations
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
              icon
              members_count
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
        pipe(id: $pipeId) {
          cards(first: $first) {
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
      }
    `;

    const data = await this.graphqlRequest<{ 
      pipe: { 
        cards: { 
          edges: { node: PipefyCard }[] 
        } 
      } 
    }>(query, { pipeId, first: limit });

    return data.pipe.cards.edges.map(edge => edge.node);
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
}
