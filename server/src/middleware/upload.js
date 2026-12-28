import multer from "multer";

const allowedExtensions = new Set([".txt", ".md", ".csv", ".pdf", ".xlsx"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1
  },
  fileFilter(_req, file, callback) {
    const extension = file.originalname.toLowerCase().match(/\.[^.]+$/)?.[0];
    if (!extension || !allowedExtensions.has(extension)) {
      const error = new Error("Supported files are .txt, .md, .csv, .pdf, and .xlsx.");
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  }
});

export function uploadKnowledgeFile(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      error.message = "Files must be 10 MB or smaller.";
      error.status = 413;
    } else if (!error.status) {
      error.status = 400;
    }
    return next(error);
  });
}
