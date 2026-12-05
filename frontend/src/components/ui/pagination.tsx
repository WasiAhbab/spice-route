"use client";
export function Pagination({
  page,
  pages,
  total,
  size,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}) {
  if (!total) return null;
  return (
    <div className="directory-toolbar pagination">
      <small>
        Showing {page * size + 1}–{Math.min((page + 1) * size, total)} of {total} · Page {page + 1}{" "}
        of {pages}
      </small>
      <div className="directory-actions">
        <button
          type="button"
          className="secondary"
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="secondary"
          disabled={page + 1 >= pages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
