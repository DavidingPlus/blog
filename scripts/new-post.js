/* This is a script to create a new post markdown file with front-matter */

import fs from "fs"
import path from "path"

function crc32Hex(value) {
  let crc = 0xffffffff
  for (const byte of Buffer.from(value, "utf8")) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16)
}

function hasSlugCollision(directory, slug) {
  if (!fs.existsSync(directory)) return false
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (hasSlugCollision(entryPath, slug)) return true
    } else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) {
      const source = fs.readFileSync(entryPath, "utf8")
      const frontmatter = source.match(/^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
      const match = frontmatter?.[1].match(/^slug:\s*["']?([0-9a-f]+)["']?\s*(?:#.*)?$/im)
      if (match?.[1].toLowerCase() === slug) return true
      if (!match && path.relative(targetDir, entryPath).replace(/\\/g, "/").replace(/\.(md|mdx)$/i, "").toLowerCase() === slug) return true
    }
  }
  return false
}

function getDate() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, "0")
  const day = String(today.getDate()).padStart(2, "0")
  const hours = String(today.getHours()).padStart(2, "0")
  const minutes = String(today.getMinutes()).padStart(2, "0")
  const seconds = String(today.getSeconds()).padStart(2, "0")

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

const args = process.argv.slice(2)

if (args.length === 0) {
  console.error(`Error: No filename argument provided
Usage: npm run new-post -- <filename>`)
  process.exit(1) // Terminate the script and return error code 1
}

let fileName = args[0]

// Add .md extension if not present
const fileExtensionRegex = /\.(md|mdx)$/i
if (!fileExtensionRegex.test(fileName)) {
  fileName += ".md"
}

const targetDir = "./src/content/posts/"
const fullPath = path.join(targetDir, fileName)

if (fs.existsSync(fullPath)) {
  console.error(`Error: File ${fullPath} already exists `)
  process.exit(1)
}

const slug = crc32Hex(args[0])
if (hasSlugCollision(targetDir, slug)) {
  console.error(`Error: Slug ${slug} already exists. Choose a different title.`)
  process.exit(1)
}

// recursive mode creates multi-level directories
const dirPath = path.dirname(fullPath)
if (!fs.existsSync(dirPath)) {
  fs.mkdirSync(dirPath, { recursive: true })
}

const date = getDate()
const content = `---
title: ${JSON.stringify(args[0])}
slug: "${slug}"
published: ${date}
updated: ${date}
category: ""
draft: false
lang: zh_CN
---

<meta name="referrer" content="no-referrer"/>
`

fs.writeFileSync(path.join(targetDir, fileName), content)

console.log(`Post ${fullPath} created`)
