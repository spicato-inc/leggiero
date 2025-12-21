import fs from "fs";
import path from "path";
import sharp from "sharp";
import { getExtension, ensureDirectoryExists } from "./file-utils.mjs";

/**
 * サポートされている画像フォーマットかどうかチェック
 * @param {string} filename ファイル名またはパス
 * @returns {boolean} サポート対象のフォーマットかどうか
 */
export function isSupportedImageFormat(filename) {
  // パスからファイル名を取得し、拡張子を確認
  const ext = getExtension(filename);
  // 拡張子がない場合やサポート対象外の場合はfalse
  if (!ext) return false;
  return ["jpg", "jpeg", "png", "gif", "svg"].includes(ext.toLowerCase());
}

/**
 * SVGファイルの場合は単純コピー、それ以外は圧縮処理を行う
 * @param {string} inputFile 入力ファイルパス
 * @param {string} outputPath 出力ディレクトリパス
 * @param {Object} config 設定オブジェクト
 * @returns {Promise} 処理の完了を表すPromise
 */
export async function processImage(inputFile, outputPath, config) {
  const fileName = path.basename(inputFile);
  const fileFormat = getExtension(fileName);

  try {
    ensureDirectoryExists(outputPath);

    // ファイルの存在確認
    if (!fs.existsSync(inputFile)) {
      throw new Error(`入力ファイルが見つかりません: ${inputFile}`);
    }

    // サポート対象外の形式の場合は警告メッセージだけ表示して続行
    if (!isSupportedImageFormat(fileName)) {
      console.log(`\u001b[1;33m スキップ: 未対応の形式です: ${fileName}`);
      return;
    }

    // SVGはコピーのみ
    if (fileFormat === "svg") {
      await fs.promises.copyFile(inputFile, path.join(outputPath, fileName));
      console.log(`\u001b[1;32m ${fileName}を${outputPath}に複製しました。`);
      return;
    }

    // 圧縮処理
    await compressImage(inputFile, outputPath, fileName, fileFormat, config);
  } catch (err) {
    throw err;
  }
}

/**
 * 画像を圧縮し、必要に応じてWebP形式も生成
 * @param {string} inputFile 入力ファイルパス
 * @param {string} outputPath 出力ディレクトリパス
 * @param {string} fileName ファイル名
 * @param {string} fileFormat ファイル形式
 * @param {Object} config 設定オブジェクト
 * @returns {Promise} 処理の完了を表すPromise
 */
async function compressImage(
  inputFile,
  outputPath,
  fileName,
  fileFormat,
  config
) {
  try {
    // 共通のsharpオプション
    const sharpOptions = {
      animated: true, // GIF, APNGアニメーション対応
    };

    // WebP生成が必要かどうか（ファイル名に no-webp が含まれていない場合）
    const shouldGenerateWebp = !fileName.includes("no-webp");
    const shouldGenerateAvif = !fileName.includes("no-avif");

    // webpのみ出力の場合
    if (config.only === "webp") {
      if (shouldGenerateWebp) {
        try {
          const webpPath = path.join(
            outputPath,
            fileName.replace(/\.[^/.]+$/, ".webp")
          );
          // 都度ファイルを読み込む
          const webpInfo = await sharp(inputFile, sharpOptions)
            .webp({ quality: config.quality.webp })
            .toFile(webpPath);
          console.log(
            `\u001b[1;32m ${fileName}をWebP形式に変換しました。 ${
              webpInfo.size / 1000
            }KB`
          );
        } catch (webpErr) {
          console.error(
            `\u001b[1;31m WebP変換エラー (${fileName}): ${webpErr.message}`
          );
          // WebP変換に失敗してもエラーを投げずに続行
        }
      }

      return;
    }

    // avifのみ出力の場合
    if (config.only === "avif") {
      if (shouldGenerateAvif) {
        try {
          const avifPath = path.join(
            outputPath,
            fileName.replace(/\.[^/.]+$/, ".avif")
          );
          // 都度ファイルを読み込む
          const avifInfo = await sharp(inputFile, sharpOptions)
            .avif({ quality: config.quality.avif })
            .toFile(avifPath);
          console.log(
            `\u001b[1;32m ${fileName}をAVIF形式に変換しました。 ${
              avifInfo.size / 1000
            }KB`
          );
        } catch (avifErr) {
          console.error(
            `\u001b[1;31m AVIF変換エラー (${fileName}): ${avifErr.message}`
          );
          // AVIF変換に失敗してもエラーを投げずに続行
        }
      }

      return;
    }

    // c
    let imageProcessor = sharp(inputFile, sharpOptions);
    switch (fileFormat) {
      case "jpg":
      case "jpeg":
        imageProcessor = imageProcessor.jpeg({ quality: config.quality.jpg });
        break;
      case "png":
        imageProcessor = imageProcessor.png({ quality: config.quality.png });
        break;
      case "gif":
        imageProcessor = imageProcessor.gif({ quality: config.quality.gif });
        break;
      default:
        console.log(
          `\u001b[1;33m 未対応の形式です: ${fileFormat} (${fileName})`
        );
        return;
    }

    // 元フォーマットで保存
    const outputFilePath = path.join(outputPath, fileName);
    const info = await imageProcessor.toFile(outputFilePath);
    console.log(
      `\u001b[1;32m ${fileName}を圧縮しました。 ${info.size / 1000}KB`
    );

    // WebPも生成する場合
    if (shouldGenerateWebp && config.webp) {
      const webpDir = path.join(outputPath, "webp");
      try {
        ensureDirectoryExists(webpDir);
        const webpPath = path.join(
          webpDir,
          fileName.replace(/\.[^/.]+$/, ".webp")
        );

        // 都度ファイルを読み込む
        const webpInfo = await sharp(inputFile, sharpOptions)
          .webp({ quality: config.quality.webp })
          .toFile(webpPath);
        console.log(
          `\u001b[1;32m ${fileName}をWebP形式に変換しました。 ${
            webpInfo.size / 1000
          }KB`
        );
      } catch (webpErr) {
        console.error(
          `\u001b[1;31m WebP変換エラー (${fileName}): ${webpErr.message}`
        );
        // WebP変換に失敗しても元画像は保存できているので成功とする
      }
    }

    // AVIFも生成する場合
    if (shouldGenerateAvif && config.avif) {
      const avifDir = path.join(outputPath, "avif");
      try {
        ensureDirectoryExists(avifDir);
        const avifPath = path.join(
          avifDir,
          fileName.replace(/\.[^/.]+$/, ".avif")
        );

        // 都度ファイルを読み込む
        const avifInfo = await sharp(inputFile, sharpOptions)
          .avif({ quality: config.quality.avif })
          .toFile(avifPath);
        console.log(
          `\u001b[1;32m ${fileName}をAVIF形式に変換しました。 ${
            avifInfo.size / 1000
          }KB`
        );
      } catch (avifErr) {
        console.error(
          `\u001b[1;31m AVIF変換エラー (${fileName}): ${avifErr.message}`
        );
        // AVIF変換に失敗しても元画像は保存できているので成功とする
      }
    }
  } catch (error) {
    // sharpの読み込みエラーなど
    console.error(
      `\u001b[1;31m 画像処理中に予期せぬエラーが発生しました (${fileName}): ${error.message}`
    );
    throw error;
  }
}
