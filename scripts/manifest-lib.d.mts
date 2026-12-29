export interface ContentManifest {
  pages: string[]
  settings: string[]
  styles: string[]
  images: string[]
  // Short content fingerprint per file, keyed by its path under content/.
  hashes: Record<string, string>
}

export function regenerateManifest (contentDir: string): Promise<ContentManifest>

// Every template's own manifest (content/templates/<type>/manifest.json).
export function regenerateTemplateManifests (contentDir: string): Promise<Record<string, ContentManifest>>
