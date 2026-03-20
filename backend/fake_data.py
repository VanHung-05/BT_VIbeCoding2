import os
from datetime import date, timedelta

from db import query_one, run_transaction


def table_count(table: str) -> int:
  row = query_one(f"SELECT COUNT(*) AS cnt FROM {table}")
  return int(row["cnt"])


def get_one_value(sql: str, params=()):
  row = query_one(sql, params)
  if not row:
    return None
  return next(iter(row.values()))


def main():
  # Ensure we have a librarian staff account for borrow_records.
  librarian_id = get_one_value(
    "SELECT id FROM users WHERE role = 'LIBRARIAN' ORDER BY id LIMIT 1"
  )
  if not librarian_id:
    raise RuntimeError(
      "Không tìm thấy tài khoản LIBRARIAN trong bảng `users`. "
      "Hãy chạy `python3 init_db.py` trước để tạo dữ liệu hệ thống."
    )

  with_data_inserted = False

  if table_count("categories") == 0:
    categories = [
      {"name": "Công nghệ thông tin", "description": "Chuyên ngành nền tảng IT."},
      {"name": "Khoa học dữ liệu", "description": "Phân tích và khai phá dữ liệu."},
      {"name": "Toán rời rạc", "description": "Lý thuyết toán cho ứng dụng CS."},
    ]

    def tx(conn, cur):
      cur.execute("SELECT 1")
      for c in categories:
        cur.execute(
          """
          INSERT INTO categories (name, description)
          VALUES (%s,%s)
          """,
          (c["name"], c.get("description")),
        )

    run_transaction(tx)
    with_data_inserted = True
  else:
    # Categories đã tồn tại nhưng có thể không có đúng bộ dữ liệu mẫu.
    # Đảm bảo luôn có 3 chuyên ngành cần cho book_titles bên dưới.
    categories = [
      {"name": "Công nghệ thông tin", "description": "Chuyên ngành nền tảng IT."},
      {"name": "Khoa học dữ liệu", "description": "Phân tích và khai phá dữ liệu."},
      {"name": "Toán rời rạc", "description": "Lý thuyết toán cho ứng dụng CS."},
    ]

    def tx(conn, cur):
      for c in categories:
        cur.execute(
          """
          INSERT INTO categories (name, description)
          SELECT %s, %s
          WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = %s)
          """,
          (c["name"], c.get("description"), c["name"]),
        )

    run_transaction(tx)

  # Readers (fixed ids so UI can reference quickly)
  reader_rows = [
    {
      "id": 201,
      "full_name": "Nguyễn Văn An",
      "readerClass": "KTLT01",
      "date_of_birth": date(2004, 3, 10),
      "gender": "Nam",
    },
    {
      "id": 202,
      "full_name": "Trần Thị Bình",
      "readerClass": "KTLT02",
      "date_of_birth": date(2004, 8, 21),
      "gender": "Nữ",
    },
    {
      "id": 203,
      "full_name": "Lê Minh Châu",
      "readerClass": "KTLT03",
      "date_of_birth": date(2005, 1, 5),
      "gender": "Nam",
    },
  ]

  if table_count("readers") == 0:
    with_data_inserted = True

    def tx(conn, cur):
      for r in reader_rows:
        cur.execute(
          """
          INSERT INTO readers (id, full_name, class_name, date_of_birth, gender)
          VALUES (%s,%s,%s,%s,%s)
          """,
          (
            r["id"],
            r["full_name"],
            r["readerClass"],
            r["date_of_birth"],
            r["gender"],
          ),
        )

    run_transaction(tx)

  if table_count("book_titles") == 0:
    with_data_inserted = True
    # Map category names -> ids
    cat1 = get_one_value(
      "SELECT id FROM categories WHERE name = %s",
      ("Công nghệ thông tin",),
    )
    cat2 = get_one_value(
      "SELECT id FROM categories WHERE name = %s",
      ("Khoa học dữ liệu",),
    )
    cat3 = get_one_value(
      "SELECT id FROM categories WHERE name = %s",
      ("Toán rời rạc",),
    )
    # Nếu categories tồn tại nhưng thiếu đúng 3 chuyên ngành mẫu,
    # ta sẽ đảm bảo tạo chúng ngay trước khi tạo book_titles.
    if not (cat1 and cat2 and cat3):
      def tx(conn, cur):
        for c in [
          {"name": "Công nghệ thông tin", "description": "Chuyên ngành nền tảng IT."},
          {"name": "Khoa học dữ liệu", "description": "Phân tích và khai phá dữ liệu."},
          {"name": "Toán rời rạc", "description": "Lý thuyết toán cho ứng dụng CS."},
        ]:
          cur.execute(
            """
            INSERT INTO categories (name, description)
            SELECT %s, %s
            WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = %s)
            """,
            (c["name"], c.get("description"), c["name"]),
          )

      run_transaction(tx)
      cat1 = get_one_value(
        "SELECT id FROM categories WHERE name = %s",
        ("Công nghệ thông tin",),
      )
      cat2 = get_one_value(
        "SELECT id FROM categories WHERE name = %s",
        ("Khoa học dữ liệu",),
      )
      cat3 = get_one_value(
        "SELECT id FROM categories WHERE name = %s",
        ("Toán rời rạc",),
      )

    if not (cat1 and cat2 and cat3):
      raise RuntimeError("Chưa có đủ chuyên ngành để tạo book_titles.")

    titles = [
      {
        "title": "Giải thuật & Cấu trúc dữ liệu",
        "publisher": "NXB Giáo dục",
        "pages": 520,
        "size": "14x20",
        "author": "A. Author",
        "category_id": cat1,
      },
      {
        "title": "Machine Learning cơ bản",
        "publisher": "NXB KHKT",
        "pages": 420,
        "size": "14x20",
        "author": "B. Author",
        "category_id": cat2,
      },
      {
        "title": "Toán rời rạc cho tin học",
        "publisher": "NXB Đại học",
        "pages": 360,
        "size": "14x20",
        "author": "C. Author",
        "category_id": cat3,
      },
    ]

    def tx(conn, cur):
      for t in titles:
        cur.execute(
          """
          INSERT INTO book_titles (title, publisher, pages, size, author, category_id)
          VALUES (%s,%s,%s,%s,%s,%s)
          """,
          (
            t["title"],
            t.get("publisher"),
            t.get("pages"),
            t.get("size"),
            t.get("author"),
            t["category_id"],
          ),
        )

    run_transaction(tx)

  if table_count("book_copies") == 0:
    with_data_inserted = True
    bt1 = get_one_value(
      """
      SELECT id
      FROM book_titles
      WHERE title IN (%s, %s)
      ORDER BY CASE WHEN title = %s THEN 0 ELSE 1 END
      LIMIT 1
      """,
      (
        "Giải thuật & Cấu trúc dữ liệu",
        "Cấu trúc dữ liệu & Giải thuật",
        "Giải thuật & Cấu trúc dữ liệu",
      ),
    )
    bt2 = get_one_value("SELECT id FROM book_titles WHERE title = %s", ("Machine Learning cơ bản",))
    bt3 = get_one_value("SELECT id FROM book_titles WHERE title = %s", ("Toán rời rạc cho tin học",))
    if not (bt1 and bt2 and bt3):
      raise RuntimeError("Chưa có đủ book_titles để tạo book_copies.")

    today = date.today()
    copies = [
      # Available pool
      {"book_title_id": bt1, "status": "AVAILABLE", "import_date": today - timedelta(days=30)},
      {"book_title_id": bt1, "status": "AVAILABLE", "import_date": today - timedelta(days=25)},
      {"book_title_id": bt2, "status": "AVAILABLE", "import_date": today - timedelta(days=20)},
      {"book_title_id": bt2, "status": "AVAILABLE", "import_date": today - timedelta(days=15)},
      {"book_title_id": bt3, "status": "AVAILABLE", "import_date": today - timedelta(days=10)},
    ]

    def tx(conn, cur):
      for c in copies:
        cur.execute(
          """
          INSERT INTO book_copies (book_title_id, status, import_date)
          VALUES (%s,%s,%s)
          """,
          (c["book_title_id"], c["status"], c["import_date"]),
        )

    run_transaction(tx)

  # Borrow records: create one active borrow + one returned borrow.
  if table_count("borrow_records") == 0:
    with_data_inserted = True

    def tx(conn, cur):
      # Active borrow: reader 201 borrows one available copy
      reader_active_id = 201
      reader_returned_id = 202

      # pick an AVAILABLE copy (after our copy seed)
      cur.execute(
        """
        SELECT id
        FROM book_copies
        WHERE status = 'AVAILABLE'
        ORDER BY id ASC
        LIMIT 1
        """
      )
      active_copy_id = cur.fetchone()["id"]
      cur.execute(
        """
        INSERT INTO borrow_records (book_copy_id, reader_id, librarian_id, borrow_date, return_date, status)
        VALUES (%s,%s,%s,%s,NULL,'BORROWING')
        RETURNING id
        """,
        (active_copy_id, reader_active_id, librarian_id, date.today()),
      )
      cur.fetchone()

      cur.execute(
        "UPDATE book_copies SET status = 'BORROWED' WHERE id = %s",
        (active_copy_id,),
      )

      # Returned borrow: reader 202 borrows another available copy then returns it.
      cur.execute(
        """
        SELECT id
        FROM book_copies
        WHERE status = 'AVAILABLE'
        ORDER BY id ASC
        LIMIT 1
        """
      )
      returned_copy_id = cur.fetchone()["id"]

      returned_date = date.today() - timedelta(days=3)
      cur.execute(
        """
        INSERT INTO borrow_records (book_copy_id, reader_id, librarian_id, borrow_date, return_date, status)
        VALUES (%s,%s,%s,%s,%s,'RETURNED')
        """,
        (returned_copy_id, reader_returned_id, librarian_id, returned_date, returned_date),
      )
      # update copy status back to AVAILABLE
      cur.execute(
        "UPDATE book_copies SET status = 'AVAILABLE' WHERE id = %s",
        (returned_copy_id,),
      )

    run_transaction(tx)

  if with_data_inserted:
    print("Dữ liệu giả đã được thêm vào hệ thống (nếu các bảng đang rỗng).")
  else:
    print("Hệ thống đã có dữ liệu sẵn; không thêm gì thêm.")


if __name__ == "__main__":
  main()

