import { NotionClient } from './notion-client.js';
import { ImageHandler } from './image-handler.js';
import ejs from 'ejs';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');

/**
 * Adjust a hex color brightness
 * @param {string} hex - Hex color code
 * @param {number} percent - Percentage to lighten (positive) or darken (negative)
 */
function adjustColor(hex, percent) {
  // Remove # if present
  hex = hex.replace(/^#/, '');

  // Parse hex to RGB
  let r = parseInt(hex.substring(0, 2), 16);
  let g = parseInt(hex.substring(2, 4), 16);
  let b = parseInt(hex.substring(4, 6), 16);

  // Adjust brightness
  r = Math.min(255, Math.max(0, r + (percent * 255 / 100)));
  g = Math.min(255, Math.max(0, g + (percent * 255 / 100)));
  b = Math.min(255, Math.max(0, b + (percent * 255 / 100)));

  // Convert back to hex
  return '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
}

/**
 * Get contrasting text color (black or white) based on background
 * @param {string} hex - Background hex color
 */
function getContrastColor(hex) {
  hex = hex.replace(/^#/, '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  // Calculate luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.5 ? '#232323' : '#FFFFFF';
}

/**
 * Extract legacy section HTML from original index.html
 * This preserves the complex SVG hover icons for legacy projects
 */
function extractLegacySections(indexHtml) {
  const sections = {};
  const slugToSection = {
    'echo': 'section-echo',
    'wechat': 'section-wechat',
    'ddz': 'section-ddz',
    'flyme': 'section-flyme',
    'qq': 'section-qq',
    'old-days': 'section-olddays'
  };

  for (const [slug, sectionClass] of Object.entries(slugToSection)) {
    // Match the entire section including SVG
    const regex = new RegExp(
      `<section class="section ${sectionClass}"[^>]*>[\\s\\S]*?<\\/section>`,
      'i'
    );
    const match = indexHtml.match(regex);
    if (match) {
      sections[slug] = match[0];
    }
  }

  return sections;
}

/**
 * Build the homepage
 */
async function buildHomepage(projects, legacySections) {
  const templatePath = join(__dirname, 'templates', 'index.ejs');
  const outputPath = join(ROOT_DIR, 'index.html');

  // Read the original index.html to extract parts we want to keep
  const originalIndexPath = join(ROOT_DIR, 'index.html');
  let originalIndex = '';
  if (existsSync(originalIndexPath)) {
    originalIndex = readFileSync(originalIndexPath, 'utf8');
  }

  // Extract intro section
  const introMatch = originalIndex.match(
    /<section class="section-intro"[^>]*>[\s\S]*?<\/section>/
  );
  const introSection = introMatch ? introMatch[0] : '';

  // Extract contact section
  const contactMatch = originalIndex.match(
    /<section class="section-contact"[^>]*>[\s\S]*?<\/section>/
  );
  const contactSection = contactMatch ? contactMatch[0] : '';

  // Build project sections HTML
  let projectSectionsHtml = '';
  for (const project of projects) {
    if (project.type === 'legacy' && legacySections[project.slug]) {
      // Use the original section with SVG hover icons
      let section = legacySections[project.slug];
      // Update the description if provided from Notion
      if (project.cardDescription) {
        section = section.replace(
          /<p class="font-section-desc">[\s\S]*?<\/p>/,
          `<p class="font-section-desc">${project.cardDescription}</p>`
        );
      }
      projectSectionsHtml += '\n    ' + section + '\n';
    } else if (project.type === 'new') {
      // Generate new project card
      const bgStyle = project.localCoverImage
        ? `background-image: url('${project.localCoverImage}'); background-color: ${project.themeColor};`
        : `background-color: ${project.themeColor};`;

      projectSectionsHtml += `
    <section class="section section-new" style="${bgStyle} background-size: cover; background-position: center;" onclick="location.href='${project.slug}.html';">
      <div class="content">
        <h1 class="font-section-title">${project.name}</h1>
        <p class="font-section-desc">${project.cardDescription || ''}</p>
      </div>
    </section>
`;
    }
  }

  // Construct the full HTML
  const html = `<!DOCTYPE html>
<html lang="">

<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="p:domain_verify" content="3f96d145d3aac719788cf0926168eb39" />
  <title>Han Li</title>
  <link rel='shortcut icon' type='image/png' href='images/favicon.png' />
  <script type='text/javascript' src="addons/p5.min.js"></script>
  <script type='text/javascript' src="addons/p5.dom.min.js"></script>
  <script type='text/javascript' src="js/sketch-seeking.js"></script>
  <script type='text/javascript' src='https://cdnjs.cloudflare.com/ajax/libs/jquery/3.2.1/jquery.min.js'></script>
  <script type='text/javascript' src='addons/jquery.mousewheel.min.js'></script>
  <link rel="stylesheet" type="text/css" href="css/style.css">
  <script type='text/javascript'>
    window.onload = function () {
      document.getElementById("loading").style.right = "120%";
      document.getElementById("loading").style.opacity = "0";
    }
    $(document).ready(function () {
      $('html, body, *').mousewheel(function (e) {

        // console.log(e.deltaX, e.deltaY, e.deltaFactor);
        this.scrollLeft += (e.deltaX - e.deltaY) * e.deltaFactor;
        if (e && e.preventDefault) {
          e.preventDefault();
        } else {
          window.event.returnValue = false; //IE
        }
      });
    });
  </script>
</head>

<body ontouchstart="">
  <div id="loading">
    <svg width="70" height="70" viewbox="0 0 70 70" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path class="loading-svg" d="M26 21V41L36 43V23V32.5L46 35V25V47" stroke="#2C7632" stroke-width="4" />
    </svg>
  </div>

  <div class="wrapper">

    ${introSection}
${projectSectionsHtml}
    ${contactSection}

  </div>
</body>
</html>`;

  writeFileSync(outputPath, html, 'utf8');
  console.log('Generated: index.html');
}

/**
 * Build a new project detail page
 */
async function buildNewProjectPage(project, nextProject) {
  const templatePath = join(__dirname, 'templates', 'new-project.ejs');
  const outputPath = join(ROOT_DIR, `${project.slug}.html`);

  const template = readFileSync(templatePath, 'utf8');

  const html = ejs.render(template, {
    project,
    nextProject,
    adjustColor,
    getContrastColor,
  });

  writeFileSync(outputPath, html, 'utf8');
  console.log(`Generated: ${project.slug}.html`);
}

/**
 * Main build function
 */
async function build() {
  console.log('Starting Notion sync...\n');

  // Check for required environment variables
  const requiredEnvVars = ['NOTION_TOKEN', 'NOTION_LEGACY_DB', 'NOTION_NEW_PROJECTS_DB'];
  const missing = requiredEnvVars.filter(v => !process.env[v]);

  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing.join(', '));
    console.error('\nPlease set the following environment variables:');
    console.error('  NOTION_TOKEN - Your Notion integration token');
    console.error('  NOTION_LEGACY_DB - Legacy Projects database ID');
    console.error('  NOTION_NEW_PROJECTS_DB - New Projects database ID');
    process.exit(1);
  }

  try {
    // Initialize clients
    const notionClient = new NotionClient();
    const imageHandler = new ImageHandler(ROOT_DIR);

    // Fetch all projects
    console.log('Fetching projects from Notion...');
    const projects = await notionClient.getAllProjects();
    console.log(`Found ${projects.length} projects\n`);

    // Process images for new projects
    console.log('Processing images...');
    for (let i = 0; i < projects.length; i++) {
      if (projects[i].type === 'new') {
        projects[i] = await imageHandler.processProjectImages(projects[i]);
      }
    }
    console.log('');

    // Read original index.html and extract legacy sections
    const originalIndexPath = join(ROOT_DIR, 'index.html');
    let legacySections = {};
    if (existsSync(originalIndexPath)) {
      const originalIndex = readFileSync(originalIndexPath, 'utf8');
      legacySections = extractLegacySections(originalIndex);
      console.log(`Extracted ${Object.keys(legacySections).length} legacy sections\n`);
    }

    // Build homepage
    console.log('Building homepage...');
    await buildHomepage(projects, legacySections);

    // Build new project pages
    const newProjects = projects.filter(p => p.type === 'new');
    if (newProjects.length > 0) {
      console.log('\nBuilding new project pages...');
      for (let i = 0; i < newProjects.length; i++) {
        const project = newProjects[i];
        // Find next project (can be legacy or new)
        const currentIndex = projects.findIndex(p => p.slug === project.slug);
        const nextProject = currentIndex < projects.length - 1
          ? projects[currentIndex + 1]
          : projects[0]; // Loop back to first project

        await buildNewProjectPage(project, nextProject);
      }
    }

    console.log('\nBuild complete!');
  } catch (error) {
    console.error('Build failed:', error);
    process.exit(1);
  }
}

// Run build
build();
