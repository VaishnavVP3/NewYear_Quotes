const fs = require('fs')
const path = require('path')
const webpack = require('webpack')

const indexPath = path.resolve(__dirname, 'index.html')
const publicPath = path.resolve(__dirname, 'public')
const quotesPath = path.resolve(__dirname, 'public/quotes.json')
const moduleScriptPattern = /<script\b[^>]*\btype=["']module["'][^>]*>([\s\S]*?)<\/script>/i

function collectFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)
    return entry.isDirectory() ? collectFiles(entryPath) : entry.isFile() ? [entryPath] : []
  })
}

class InlineHtmlPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('InlineHtmlPlugin', (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'InlineHtmlPlugin',
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
        },
        () => {
          const html = fs.readFileSync(indexPath, 'utf8')
          const quotes = fs.readFileSync(quotesPath, 'utf8')
          if (!moduleScriptPattern.test(html)) {
            throw new Error('The inline module script was not found in index.html.')
          }
          JSON.parse(quotes)
          const outputHtml = html.replace(
            moduleScriptPattern,
            '<script defer src="./bundle.js"></script>',
          )
          compilation.emitAsset('index.html', new compiler.webpack.sources.RawSource(outputHtml))
          compilation.emitAsset('quotes.json', new compiler.webpack.sources.RawSource(quotes))
          compilation.fileDependencies.add(quotesPath)
          compilation.contextDependencies.add(publicPath)
          compilation.contextDependencies.add(path.join(publicPath, 'Album us'))
          const albumImages = []
          for (const assetPath of collectFiles(publicPath)) {
            if (assetPath === quotesPath) continue
            const relativePath = path.relative(publicPath, assetPath).split(path.sep).join('/')
            if (/^Album us\//i.test(relativePath) && /\.(?:avif|gif|jpe?g|png|webp)$/i.test(relativePath)) {
              albumImages.push(
                `./${relativePath.split('/').map(encodeURIComponent).join('/')}`,
              )
            }
            compilation.emitAsset(
              relativePath,
              new compiler.webpack.sources.RawSource(fs.readFileSync(assetPath)),
            )
            compilation.fileDependencies.add(assetPath)
          }
          if (!albumImages.length) throw new Error('No supported photos were found in public/Album us.')
          compilation.emitAsset(
            'album-images.json',
            new compiler.webpack.sources.RawSource(JSON.stringify(albumImages)),
          )
        },
      )
    })
  }
}

module.exports = (env, argv) => {
  const isDev = argv.mode === 'development'

  return {
    mode: isDev ? 'development' : 'production',
    entry: indexPath,
    output: {
      filename: 'bundle.js',
      path: path.resolve(__dirname, 'dist'),
      clean: true,
      publicPath: '',
    },
    devtool: isDev ? 'source-map' : false,
    module: {
      rules: [
        {
          test: /index\.html$/,
          use: [path.resolve(__dirname, 'build/inline-html-script-loader.cjs')],
        },
        {
          test: /\.css$/i,
          use: ['style-loader', 'css-loader'],
        },
        {
          test: /\.s[ac]ss$/i,
          use: ['style-loader', 'css-loader', 'sass-loader'],
        },
      ],
    },
    resolve: {
      alias: {
        'vue$': require.resolve('vue/dist/vue.esm-bundler.js'),
      },
    },
    plugins: [
      new webpack.DefinePlugin({
        __VUE_OPTIONS_API__: true,
        __VUE_PROD_DEVTOOLS__: false,
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
      }),
      new InlineHtmlPlugin(),
    ],
    devServer: isDev
      ? {
          static: {
            directory: path.resolve(__dirname, 'dist'),
          },
          compress: true,
          port: 8081,
          hot: true,
          open: true,
          historyApiFallback: true,
        }
      : undefined,
  }
}
