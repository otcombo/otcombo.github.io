import fetch from 'node-fetch';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, writeFileSync, readdirSync } from 'fs';
import { join, extname, basename } from 'path';

/**
 * Image handler for downloading and managing images from Notion
 */
export class ImageHandler {
  constructor(baseDir) {
    this.baseDir = baseDir;
    this.imagesDir = join(baseDir, 'images', 'projects');
    this.downloadedImages = new Map(); // URL -> local path cache
  }

  /**
   * Ensure the images directory exists for a project
   */
  ensureProjectDir(slug) {
    const projectDir = join(this.imagesDir, slug);
    if (!existsSync(projectDir)) {
      mkdirSync(projectDir, { recursive: true });
    }
    return projectDir;
  }

  /**
   * Generate a hash-based filename from URL
   */
  getHashedFilename(url, extension) {
    const hash = createHash('md5').update(url).digest('hex').substring(0, 12);
    return `${hash}${extension}`;
  }

  /**
   * Extract file extension from URL or content-type
   */
  getExtension(url, contentType = '') {
    // Try to get from URL first
    const urlExt = extname(new URL(url).pathname).toLowerCase();
    if (urlExt && ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'].includes(urlExt)) {
      return urlExt;
    }

    // Fallback to content-type
    const mimeToExt = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/gif': '.gif',
      'image/webp': '.webp',
      'image/svg+xml': '.svg',
    };

    return mimeToExt[contentType] || '.jpg';
  }

  /**
   * Download an image from URL and save it locally
   * @param {string} url - The image URL (from Notion)
   * @param {string} slug - Project slug for directory organization
   * @returns {Promise<string>} Local path relative to base directory
   */
  async downloadImage(url, slug) {
    // Check cache first
    const cacheKey = `${slug}:${url}`;
    if (this.downloadedImages.has(cacheKey)) {
      return this.downloadedImages.get(cacheKey);
    }

    const projectDir = this.ensureProjectDir(slug);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const extension = this.getExtension(url, contentType);
      const filename = this.getHashedFilename(url, extension);
      const localPath = join(projectDir, filename);

      // Check if already exists (same hash = same content)
      if (!existsSync(localPath)) {
        const buffer = await response.arrayBuffer();
        writeFileSync(localPath, Buffer.from(buffer));
        console.log(`Downloaded: ${filename}`);
      } else {
        console.log(`Cached: ${filename}`);
      }

      // Return path relative to base directory
      const relativePath = `images/projects/${slug}/${filename}`;
      this.downloadedImages.set(cacheKey, relativePath);
      return relativePath;
    } catch (error) {
      console.error(`Failed to download image: ${url}`, error.message);
      return url; // Return original URL as fallback
    }
  }

  /**
   * Download a cover image for homepage
   */
  async downloadCoverImage(url, slug) {
    if (!url) return null;

    const coversDir = join(this.baseDir, 'images');
    if (!existsSync(coversDir)) {
      mkdirSync(coversDir, { recursive: true });
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch cover: ${response.status}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const extension = this.getExtension(url, contentType);
      const filename = `cover-${slug}${extension}`;
      const localPath = join(coversDir, filename);

      if (!existsSync(localPath)) {
        const buffer = await response.arrayBuffer();
        writeFileSync(localPath, Buffer.from(buffer));
        console.log(`Downloaded cover: ${filename}`);
      }

      return `images/${filename}`;
    } catch (error) {
      console.error(`Failed to download cover: ${url}`, error.message);
      return null;
    }
  }

  /**
   * Process all images in a project's content
   * @param {Object} project - Project data with content
   * @returns {Promise<Object>} Project with updated image paths
   */
  async processProjectImages(project) {
    if (!project.content || project.type === 'legacy') {
      return project;
    }

    const slug = project.slug;

    // Download cover image if exists
    if (project.coverImage) {
      project.localCoverImage = await this.downloadCoverImage(project.coverImage, slug);
    }

    // Process images in showcases
    for (const showcase of project.content.showcases) {
      for (const item of showcase.items) {
        if (item.type === 'image' && item.url) {
          item.localPath = await this.downloadImage(item.url, slug);
        }
      }
    }

    return project;
  }

  /**
   * Clean up orphaned images (images no longer referenced)
   * @param {Array<string>} usedImages - List of image paths currently in use
   */
  cleanupOrphanedImages(usedImages) {
    const usedSet = new Set(usedImages);
    let cleaned = 0;

    if (!existsSync(this.imagesDir)) return;

    const projectDirs = readdirSync(this.imagesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const projectSlug of projectDirs) {
      const projectDir = join(this.imagesDir, projectSlug);
      const files = readdirSync(projectDir);

      for (const file of files) {
        const relativePath = `images/projects/${projectSlug}/${file}`;
        if (!usedSet.has(relativePath)) {
          // For now, just log - actual deletion can be enabled later
          console.log(`Orphaned image: ${relativePath}`);
          cleaned++;
        }
      }
    }

    if (cleaned > 0) {
      console.log(`Found ${cleaned} orphaned images`);
    }
  }
}
