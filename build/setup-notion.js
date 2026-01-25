import { Client } from '@notionhq/client';

const notion = new Client({
  auth: process.env.NOTION_TOKEN,
});

// Parent page ID from user's Notion
const PARENT_PAGE_ID = '2e80fa9216118006b6abc3b1dafa37d0';

function getParentPageId() {
  return { type: 'page_id', page_id: PARENT_PAGE_ID };
}

async function createLegacyProjectsDB(parent) {
  console.log('Creating Legacy Projects database...');

  const response = await notion.databases.create({
    parent,
    title: [{ type: 'text', text: { content: 'Legacy Projects' } }],
    properties: {
      Name: { title: {} },
      Slug: { rich_text: {} },
      CardDescription: { rich_text: {} },
      Order: { number: {} },
      Status: {
        select: {
          options: [
            { name: 'Published', color: 'green' },
            { name: 'Hidden', color: 'gray' },
          ],
        },
      },
      Type: {
        select: {
          options: [
            { name: 'Legacy', color: 'blue' },
          ],
        },
      },
    },
  });

  console.log(`Created Legacy Projects DB: ${response.id}`);
  return response.id;
}

async function createNewProjectsDB(parent) {
  console.log('Creating New Projects database...');

  const response = await notion.databases.create({
    parent,
    title: [{ type: 'text', text: { content: 'New Projects' } }],
    properties: {
      Name: { title: {} },
      Slug: { rich_text: {} },
      CardDescription: { rich_text: {} },
      Order: { number: {} },
      Status: {
        select: {
          options: [
            { name: 'Draft', color: 'gray' },
            { name: 'Published', color: 'green' },
          ],
        },
      },
      Type: {
        select: {
          options: [
            { name: 'New', color: 'purple' },
          ],
        },
      },
      ThemeColor: { rich_text: {} },
      CoverImage: { files: {} },
    },
  });

  console.log(`Created New Projects DB: ${response.id}`);
  return response.id;
}

async function populateLegacyProjects(databaseId) {
  console.log('Populating legacy projects...');

  const projects = [
    { name: 'echo', slug: 'echo', desc: 'A personal memoir app exploring memory and emotion through thoughtful design.', order: 1 },
    { name: 'WeChat', slug: 'wechat', desc: 'As a UI designer, I led the WeChat iOS redesign, launched the initial Red Packet feature, and improved the design workflow.', order: 2 },
    { name: 'iBuilding', slug: 'ddz', desc: 'As a product designer, I enhanced the office rental platform for both sales teams and end users.', order: 3 },
    { name: 'Flyme OS', slug: 'flyme', desc: 'Designed Flyme OS 4.0 from the ground up, establishing style guidelines and visual consistency.', order: 4 },
    { name: 'QQ', slug: 'qq', desc: 'Redesigned core messaging experiences for one of China\'s largest social platforms.', order: 5 },
    { name: 'Back in the Days', slug: 'old-days', desc: 'A nostalgic collection of earlier design explorations and experiments.', order: 6 },
  ];

  for (const project of projects) {
    await notion.pages.create({
      parent: { database_id: databaseId },
      properties: {
        Name: { title: [{ text: { content: project.name } }] },
        Slug: { rich_text: [{ text: { content: project.slug } }] },
        CardDescription: { rich_text: [{ text: { content: project.desc } }] },
        Order: { number: project.order },
        Status: { select: { name: 'Published' } },
        Type: { select: { name: 'Legacy' } },
      },
    });
    console.log(`  Added: ${project.name}`);
  }
}

async function main() {
  console.log('Setting up Notion databases for portfolio...\n');

  try {
    // Get parent for databases
    const parent = await getParentPageId();
    console.log('Found parent page for databases.\n');

    // Create databases
    const legacyDbId = await createLegacyProjectsDB(parent);
    const newProjectsDbId = await createNewProjectsDB(parent);

    // Populate legacy projects
    console.log('');
    await populateLegacyProjects(legacyDbId);

    console.log('\n========================================');
    console.log('Setup complete! Save these database IDs:');
    console.log('========================================');
    console.log(`NOTION_LEGACY_DB=${legacyDbId}`);
    console.log(`NOTION_NEW_PROJECTS_DB=${newProjectsDbId}`);
    console.log('\nAdd these to your GitHub repository secrets.');

  } catch (error) {
    console.error('Setup failed:', error.message);
    if (error.code === 'unauthorized') {
      console.error('\nMake sure your Notion integration has access to a page.');
      console.error('Go to a Notion page → ... menu → Connections → Add your integration');
    }
    process.exit(1);
  }
}

main();
