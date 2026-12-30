/**
 * Mounts Couched's actions, and serves them over MCP. The framework's own chat
 * comes with this plugin but isn't part of the app: its routes are closed
 * (server/domain/ways-in.ts) and it is given no tools of its own, because it
 * would read what a patient hides and spend outside the limits. The Coach is
 * one structured call (server/agents/coach.ts).
 */
import { getOrgContext } from "@agent-native/core/org";
import { createAgentChatPlugin, loadActionsFromStaticRegistry } from "@agent-native/core/server";

import actionsRegistry from "../../.generated/actions-registry.js";
import { MCP_GUIDANCE } from "../mcp/guidance.js";
import { onlyOurs } from "../our-actions.js";

export default createAgentChatPlugin({
  appId: "couched",
  actions: loadActionsFromStaticRegistry(onlyOurs(actionsRegistry)),
  frameworkTools: { preset: "minimal", database: "off" },
  resolveOrgId: async (event) => (await getOrgContext(event)).orgId,
  mcp: {
    title: "Couched",
    description: "Practise therapy on invented AI patients, and see how you did.",
    instructions: MCP_GUIDANCE,
    keyToolNames: [
      "list-patients",
      "create-patient",
      "start-session",
      "send-to-patient",
      "evaluate-reply",
      "start-practice",
    ],
    // One app, and the assistant that connects does the talking: nothing to hand over to another agent.
    builtinCrossAppTools: false,
    externalAgents: {
      authenticatedReads: "off",
      writes: "allowlisted",
      denyActions: [
        "ask_app",
        "ask-agent",
        "invite-organization-member",
        "list-organization-members",
      ],
    },
    connectorCatalog: [],
  },
  systemPrompt:
    "You help with Couched, where therapists practise on invented AI patients. Use its actions; never invent a patient or a reply yourself.",
});
