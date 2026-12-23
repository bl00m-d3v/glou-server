// #997: the member's access for an outside AI assistant. Import only from shared/.

/** GET /api/user/assistant. */
export interface AssistantAccess {
  /** Whether the administrator has switched assistant access on. */
  enabled: boolean;
  /** When the member's token was made, null when they have none. */
  createdAt: string | null;
  lastUsedAt: string | null;
  /** The address an assistant connects to (MCP), and the description of the API. */
  mcpUrl: string;
  openApiUrl: string;
}
