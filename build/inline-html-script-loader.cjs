module.exports = function inlineHtmlScriptLoader(source) {
  const match = source.match(/<script\b[^>]*\btype=["']module["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!match) {
    throw new Error('The inline module script was not found in index.html.')
  }
  return match[1]
}
