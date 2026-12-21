"""Nhúng template BBTN (.docx) và file số liệu xuất xưởng (.xlsx) vào js/embedded.js
để web app chạy được khi mở trực tiếp index.html (file://) mà không cần server.

Chạy lại script này mỗi khi template hoặc file số liệu xuất xưởng thay đổi:
    python tools/build_embedded.py
"""
import base64
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
APP = pathlib.Path(__file__).resolve().parents[1]

# Template theo pha máy chính (A, B, C) và template chung 3 pha (3P, bản trống của "BBTN MBA 500kV 3 pha chung.docx").
# Tìm trong Template/Mau BBTN trước, sau đó Template/.
def tpl(name):
    for d in (ROOT / "Template" / "Mau BBTN", ROOT / "Template"):
        if (d / name).exists():
            return d / name
    return ROOT / "Template" / "Mau BBTN" / name


TEMPLATES = {
    "A": tpl("BBTN_MBA_500_A.docx"),
    "B": tpl("BBTN_MBA_500_B.docx"),
    "C": tpl("BBTN_MBA_500_C.docx"),
    "3P": tpl("BBTN MBA 500kV 3 pha chung (trong).docx"),
    # MBA 3 pha 220/110/22 kV (bản trống của "Mau BBTN MBA 110-220.docx", tạo ngoài repo)
    "110": tpl("Mau BBTN MBA 110-220 (trong).docx"),
    # Biến dòng điện bộ 3 pha (bản trống tạo ngoài repo, Template/TI)
    "TI": ROOT / "Template" / "TI" / "BBTN_TI.docx",
    # Biến điện áp kiểu tụ (bản trống tạo ngoài repo, Template/TU)
    "TU": ROOT / "Template" / "TU" / "BBTN_TU.docx",
    # Biến điện áp kiểu cảm ứng (bản trống tạo ngoài repo từ BBTN của đơn vị, Template/TU)
    "TU_CU": ROOT / "Template" / "TU" / "BBTN_TU_CU.docx",
    # Kháng điện dầu (bản trống của mẫu BBTN kháng 500 kV, tạo ngoài repo, Template/KH)
    "KH": ROOT / "Template" / "KH" / "BBTN_KH.docx",
    # Máy cắt SF6 (bản trống của mẫu BBTN MC 500 kV 4 chỗ cắt, tạo ngoài repo, Template/MC)
    "MC": ROOT / "Template" / "MC" / "BBTN_MC.docx",
    # Dao cách ly, chống sét van (bản trống của BBTN mẫu của đơn vị, tạo ngoài repo, Template/DCL, Template/CSV)
    "DCL": ROOT / "Template" / "DCL" / "BBTN_DCL.docx",
    "CSV": ROOT / "Template" / "CSV" / "BBTN_CSV.docx",
    # Kháng điện khô — kháng trung tính, kháng hạn dòng (bản trống của BBTN mẫu của đơn vị, tạo ngoài repo, Template/KK)
    "KK": ROOT / "Template" / "KK" / "BBTN_KK.docx",
}
FACTORY = ROOT / "ThinghiemHientruongMBA" / "Bao_Cao_Thu_Nghiem_3_MBA_500kV_Di_Linh-v4.xlsx"
# Test report sứ RIP Hitachi + bảng hệ số quy đổi (sheet TestReport, TraCuu)
BUSHING_TR = ROOT / "ThinghiemHientruongMBA" / "SuRIP_Hitachi_QuyDoi20C.xlsx"


def b64(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def main():
    data = {
        "templates": {k: {"name": p.name, "b64": b64(p)} for k, p in TEMPLATES.items() if p.exists()},
        "factory": {"name": FACTORY.name, "b64": b64(FACTORY)},
    }
    if BUSHING_TR.exists():
        data["bushingTR"] = {"name": BUSHING_TR.name, "b64": b64(BUSHING_TR)}
    out = APP / "js" / "embedded.js"
    out.write_text(
        "// Tự sinh bởi tools/build_embedded.py — không sửa tay.\n"
        "window.EMBEDDED = " + json.dumps(data) + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {out} ({out.stat().st_size // 1024} KB): templates={list(data['templates'])}, factory={FACTORY.name}")


if __name__ == "__main__":
    main()
