import { requireAuthenticatedUser } from '../../utils/auth'
import { parseSpreadsheetBuffer } from '../../services/imports/excel-parser.service'

export default defineEventHandler(async (event) => {
  await requireAuthenticatedUser(event)

  const multipartFormData = await readMultipartFormData(event)

  if (!multipartFormData || multipartFormData.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'هیچ فایلی ارسال نشده است.'
    })
  }

  const fileItem = multipartFormData.find(item => item.name === 'file' || Boolean(item.filename))

  if (!fileItem || !fileItem.data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'فایل معتبری یافت نشد.'
    })
  }

  const targetSheetName = multipartFormData.find(item => item.name === 'sheetName')?.data?.toString('utf-8')

  try {
    const parseResult = parseSpreadsheetBuffer(fileItem.data, targetSheetName)

    return {
      success: true,
      fileName: fileItem.filename || 'uploaded_file',
      fileSize: fileItem.data.length,
      sheetNames: parseResult.sheetNamesList,
      selectedSheet: parseResult.selectedSheet
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'خطا در خواندن فایل اکسل.'
    throw createError({
      statusCode: 422,
      statusMessage: errorMessage
    })
  }
})
