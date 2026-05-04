#!/usr/bin/env node
import {
  bufferGraphql,
  loadEnvFiles,
} from "./social-utils.mjs";

loadEnvFiles();

const orgData = await bufferGraphql(`
  query GetOrganizations {
    account {
      organizations {
        id
        name
      }
    }
  }
`);

const organizations = orgData.account?.organizations ?? [];
if (organizations.length === 0) {
  throw new Error("No Buffer organizations found for this API key.");
}

for (const org of organizations) {
  console.log(`\n${org.name} (${org.id})`);
  const channelData = await bufferGraphql(`
    query GetChannels {
      channels(input: { organizationId: ${JSON.stringify(org.id)} }) {
        id
        name
        displayName
        service
        isQueuePaused
      }
    }
  `);

  for (const channel of channelData.channels ?? []) {
    const paused = channel.isQueuePaused ? " paused" : "";
    console.log(
      `- ${channel.service}: ${channel.displayName || channel.name} (${channel.id})${paused}`,
    );
  }
}
