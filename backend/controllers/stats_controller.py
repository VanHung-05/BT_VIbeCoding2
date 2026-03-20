from utils.auth import require_auth
from utils.response import success
from db import query_one


@require_auth(["LIBRARIAN", "ADMIN"])
def overview_stats():
  """
  Trả về các số liệu tổng quan để hiển thị dashboard.
  """
  row = query_one(
    """
    SELECT
      (SELECT COUNT(*) FROM book_titles) AS total_books,
      (SELECT COUNT(*) FROM book_copies) AS total_copies,
      (SELECT COUNT(*) FROM readers) AS total_readers,
      (SELECT COUNT(*)
        FROM borrow_records
       WHERE status = 'BORROWING' AND return_date IS NULL
      ) AS total_borrowing
    """
  )
  return success(row)

