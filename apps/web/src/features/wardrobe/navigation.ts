export const WARDROBE_PATH = '/app/wardrobe';
export const ARCHIVE_PATH = `${WARDROBE_PATH}?status=archived`;
export const DELETED_PATH = `${WARDROBE_PATH}/deleted`;
export const itemPath = (id: string) => `${WARDROBE_PATH}/${id}`;

/** Travels with a link, so the next page knows how the user got there. */
export const FROM_GRID = 'from-grid';
export const AFTER_DELETE = 'after-delete';
