# Web to Notion Export Userscript

A powerful Tampermonkey/Greasemonkey userscript that exports web page content to Notion with intelligent content extraction.

## Features

- **Intelligent Content Extraction**: Automatically identifies and extracts main article content from various websites
- **Multi-Site Support**: Specialized extraction for:
  - Discourse forums (NodeLoc, Linux.do, etc.)
  - Qwen Chat (chat.qwen.ai)
  - Generic websites with automatic content detection
- **Rich Content Support**: Preserves images, code blocks, tables, lists, and formatted text
- **File Upload**: Supports uploading images and attachments to Notion
- **Clean Export**: Removes navigation, ads, sidebars, and other non-essential content

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Greasemonkey](https://www.greemonkey.net/)
2. Click on the extension and create a new script
3. Copy the content of `web-to-notion.user.js` and paste it into the editor
4. Save the script

## Configuration

1. Create a Notion Integration at [Notion Developers](https://www.notion.so/my-integrations)
2. Copy the Integration Token (API Key)
3. Open any web page and click the export panel
4. Enter your Notion API Key and Page ID

### Getting the Page ID

1. Open the Notion page where you want to export content
2. Copy the URL - the Page ID is the 32-character string in the URL
3. Example: `https://www.notion.so/workspace/Page-Title-323254b4c8c28126a814f501fa37dad2` → Page ID: `323254b4c8c28126a814f501fa37dad2`

## Supported Sites

| Site Type | Features |
|-----------|----------|
| Discourse Forums | Extracts main post content only, excludes replies and navigation |
| Qwen Chat | Extracts AI responses with full formatting |
| Generic Sites | Automatic content detection with fallback |

## Content Cleaning

The script automatically removes:
- Navigation headers and footers
- Sidebars and table of contents
- Advertisements and promotional content
- Social media sharing buttons
- Related posts/recommendations
- Comments sections (for forum posts)
- SVG icons and decorative elements
- Video/audio players (links are preserved)

## License

MIT License

## Author

flobby
