import multer from "multer";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

/**
 * Files stay in memory instead of being written to disk: the same buffer is
 * sent to R2 and to the vision model, so there is no temp-file cleanup and no
 * extra disk I/O on the request path.
 */
export const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
    },
    fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith("image/")) {
            cb(new Error("Only image files are allowed"));
            return;
        }

        cb(null, true);
    },
});

export { MAX_FILE_SIZE };
