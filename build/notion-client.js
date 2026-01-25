import { Client } from '@notionhq/client';

/**
 * Notion API client wrapper for portfolio website
 */
export class NotionClient {
  constructor() {
    this.client = new Client({
      auth: process.env.NOTION_TOKEN,
    });
    this.legacyDbId = process.env.NOTION_LEGACY_DB;
    this.newProjectsDbId = process.env.NOTION_NEW_PROJECTS_DB;
  }

  /**
   * Fetch all legacy projects from Notion
   * @returns {Promise<Array>} Array of legacy project data
   */
  async getLegacyProjects() {
    const response = await this.client.databases.query({
      database_id: this.legacyDbId,
      filter: {
        property: 'Status',
        select: {
          equals: 'Published',
        },
      },
      sorts: [
        {
          property: 'Order',
          direction: 'descending',
        },
      ],
    });

    return response.results.map((page) => this.parseLegacyProject(page));
  }

  /**
   * Fetch all new projects from Notion
   * @returns {Promise<Array>} Array of new project data with content
   */
  async getNewProjects() {
    const response = await this.client.databases.query({
      database_id: this.newProjectsDbId,
      filter: {
        property: 'Status',
        select: {
          equals: 'Published',
        },
      },
      sorts: [
        {
          property: 'Order',
          direction: 'descending',
        },
      ],
    });

    const projects = [];
    for (const page of response.results) {
      const project = await this.parseNewProject(page);
      projects.push(project);
    }
    return projects;
  }

  /**
   * Parse legacy project properties from Notion page
   */
  parseLegacyProject(page) {
    const props = page.properties;
    return {
      id: page.id,
      type: 'legacy',
      name: this.getTitle(props.Name),
      slug: this.getText(props.Slug),
      cardDescription: this.getText(props.CardDescription),
      order: this.getNumber(props.Order),
    };
  }

  /**
   * Parse new project properties and content from Notion page
   */
  async parseNewProject(page) {
    const props = page.properties;
    const content = await this.getPageContent(page.id);

    return {
      id: page.id,
      type: 'new',
      name: this.getTitle(props.Name),
      slug: this.getText(props.Slug),
      cardDescription: this.getText(props.CardDescription),
      order: this.getNumber(props.Order),
      themeColor: this.getText(props.ThemeColor) || '#333333',
      coverImage: this.getFile(props.CoverImage),
      content: content,
    };
  }

  /**
   * Fetch page content (blocks) from Notion
   */
  async getPageContent(pageId) {
    const blocks = [];
    let cursor = undefined;

    do {
      const response = await this.client.blocks.children.list({
        block_id: pageId,
        start_cursor: cursor,
        page_size: 100,
      });

      blocks.push(...response.results);
      cursor = response.has_more ? response.next_cursor : undefined;
    } while (cursor);

    return this.parseBlocks(blocks);
  }

  /**
   * Parse Notion blocks into structured content
   */
  parseBlocks(blocks) {
    const content = {
      brief: [],
      showcases: [],
    };

    let currentShowcase = null;
    let inBrief = true;

    for (const block of blocks) {
      // H2 heading starts a new showcase section
      if (block.type === 'heading_2') {
        inBrief = false;
        if (currentShowcase) {
          content.showcases.push(currentShowcase);
        }
        currentShowcase = {
          title: this.getRichText(block.heading_2.rich_text),
          description: [],
          items: [],
        };
        continue;
      }

      // Paragraph handling
      if (block.type === 'paragraph') {
        const text = this.getRichText(block.paragraph.rich_text);
        if (!text) continue;

        if (inBrief) {
          content.brief.push(text);
        } else if (currentShowcase) {
          currentShowcase.description.push(text);
        }
        continue;
      }

      // Image handling
      if (block.type === 'image') {
        if (!currentShowcase) continue;

        const imageUrl = block.image.type === 'external'
          ? block.image.external.url
          : block.image.file.url;

        currentShowcase.items.push({
          type: 'image',
          url: imageUrl,
          caption: this.getRichText(block.image.caption),
        });
        continue;
      }

      // Video handling
      if (block.type === 'video') {
        if (!currentShowcase) continue;

        const videoUrl = block.video.type === 'external'
          ? block.video.external.url
          : block.video.file.url;

        currentShowcase.items.push({
          type: 'video',
          url: videoUrl,
          caption: this.getRichText(block.video.caption),
        });
        continue;
      }

      // Embed (YouTube, etc.)
      if (block.type === 'embed') {
        if (!currentShowcase) continue;

        currentShowcase.items.push({
          type: 'embed',
          url: block.embed.url,
          caption: this.getRichText(block.embed.caption),
        });
        continue;
      }

      // Callout for special markers (phone, full, cube)
      if (block.type === 'callout') {
        if (!currentShowcase) continue;

        const icon = block.callout.icon?.emoji || '';
        const text = this.getRichText(block.callout.rich_text).toLowerCase();

        let marker = null;
        if (icon === '📱' || text.includes('phone')) {
          marker = text.includes('dark') ? 'phone-dark' : 'phone';
        } else if (icon === '🖼️' || text.includes('full')) {
          marker = 'full';
        } else if (icon === '🔲' || text.includes('cube')) {
          marker = 'cube';
        }

        if (marker) {
          // Apply marker to next items
          currentShowcase.nextItemMarker = marker;
        }
        continue;
      }

      // Divider
      if (block.type === 'divider') {
        if (currentShowcase) {
          currentShowcase.items.push({ type: 'divider' });
        }
        continue;
      }
    }

    // Don't forget the last showcase
    if (currentShowcase) {
      content.showcases.push(currentShowcase);
    }

    return content;
  }

  /**
   * Helper: Get title property value
   */
  getTitle(prop) {
    if (!prop || prop.type !== 'title') return '';
    return prop.title.map((t) => t.plain_text).join('');
  }

  /**
   * Helper: Get rich text property value
   */
  getText(prop) {
    if (!prop || prop.type !== 'rich_text') return '';
    return prop.rich_text.map((t) => t.plain_text).join('');
  }

  /**
   * Helper: Get number property value
   */
  getNumber(prop) {
    if (!prop || prop.type !== 'number') return 0;
    return prop.number || 0;
  }

  /**
   * Helper: Get file property value (first file URL)
   */
  getFile(prop) {
    if (!prop || prop.type !== 'files') return null;
    if (prop.files.length === 0) return null;
    const file = prop.files[0];
    return file.type === 'external' ? file.external.url : file.file.url;
  }

  /**
   * Helper: Get rich text from block
   */
  getRichText(richTextArray) {
    if (!richTextArray) return '';
    return richTextArray.map((t) => t.plain_text).join('');
  }

  /**
   * Get all projects (legacy + new) sorted by order
   */
  async getAllProjects() {
    const [legacy, newProjects] = await Promise.all([
      this.getLegacyProjects(),
      this.getNewProjects(),
    ]);

    const all = [...legacy, ...newProjects];
    return all.sort((a, b) => b.order - a.order);
  }
}
