import { BadRequestException } from "@nestjs/common";
import { isEmail } from "class-validator";
import { parse } from "csv-parse/sync";
import { EntityManager } from "typeorm";
import { Salon } from "../salon/salon.entity";

const xlsx = require("read-excel-file/node");
const zip = require("yauzl");

// Bound the uncompressed workbook as well as the uploaded file.
async function checkWorkbook(bytes: Buffer) {
  await new Promise<void>((resolve, reject) => {
    zip.fromBuffer(bytes, { lazyEntries: true }, (error: Error, book: any) => {
      if (error) return reject(error);
      let total = 0;
      const stop = () => {
        book.close();
        reject(new Error("Invalid workbook"));
      };
      if (book.entryCount > 200) return stop();
      book.on("error", stop);
      book.on("end", resolve);
      book.on("entry", (entry: any) => {
        if ((total += entry.uncompressedSize) > 8 * 1024 * 1024) return stop();
        if (!/^xl\/worksheets\/.*\.xml$/i.test(entry.fileName))
          return book.readEntry();
        book.openReadStream(
          entry,
          (err: Error, stream: NodeJS.ReadableStream) => {
            if (err) return stop();
            const chunks: Buffer[] = [];
            stream.on("error", stop);
            stream.on("data", (data: Buffer) => chunks.push(data));
            stream.on("end", () => {
              const sheet = Buffer.concat(chunks).toString("utf8");
              if (/<!DOCTYPE|<!ENTITY/i.test(sheet)) return stop();
              for (const match of sheet.matchAll(
                /\b(?:ref|r)=["'](?:[A-Z]+\d+:)?([A-Z]+)(\d+)["']/gi,
              )) {
                if (match[1].length > 1 || Number(match[2]) > 1024)
                  return stop();
              }
              book.readEntry();
            });
          },
        );
      });
      book.readEntry();
    });
  });
}

export async function spreadsheet(content: string, kind: string) {
  if (typeof content !== "string" || content.length > 1400000)
    throw new BadRequestException("Choose a file up to 1 MB");
  const bytes = Buffer.from(content, "base64");
  let rows: unknown[][];
  try {
    if (bytes.slice(0, 2).toString() === "PK") {
      await checkWorkbook(bytes);
      rows = await xlsx(bytes);
    } else
      rows = parse(bytes, {
        bom: true,
        skip_empty_lines: true,
        trim: true,
        max_record_size: 2048,
      });
  } catch {
    throw new BadRequestException(
      "Choose an unencrypted XLSX or UTF-8 CSV file with a small first sheet",
    );
  }
  const header =
    kind === "customers" ? "name,phone,email" : "name,price,minutes";
  if (
    !Array.isArray(rows) ||
    rows.length < 2 ||
    rows.length > 501 ||
    rows[0].map((v) => String(v).trim().toLowerCase()).join(",") !== header
  )
    throw new BadRequestException("Use 1–500 rows with columns " + header);
  const seen = new Set<string>();
  return rows.slice(1).map((row, i) => {
    const [name, a, b] = row.map((v) => String(v ?? "").trim());
    const fail = () => {
      throw new BadRequestException(
        "Check missing, duplicate or invalid values on row " + (i + 2),
      );
    };
    if (row.length !== 3 || !name || name.length > 100 || /^[=+@-]/.test(name))
      fail();
    if (kind === "customers") {
      const phone = a.replace(/[ ()-]/g, "");
      if (!/^\+?\d{8,15}$/.test(phone) || seen.has(phone) || (b && !isEmail(b)))
        fail();
      seen.add(phone);
      return { name, phone, email: b.toLowerCase() };
    }
    if (
      name.includes(",") ||
      name.length < 2 ||
      seen.has(name.toLowerCase()) ||
      !/^\d{1,7}$/.test(a) ||
      !/^\d+$/.test(b) ||
      +b < 1 ||
      +b > 1440
    )
      fail();
    seen.add(name.toLowerCase());
    return { name, price: +a, durationMinutes: +b, active: true };
  });
}
export async function importSheet(
  m: EntityManager,
  s: Salon,
  kind: string,
  rows: Awaited<ReturnType<typeof spreadsheet>>,
) {
  let added = 0;
  for (const item of rows) {
    if ("phone" in item) {
      const changed = await m.query(
        "INSERT INTO shop_contacts(salon,name,phone,email) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING phone",
        [s.id, item.name, item.phone, item.email],
      );
      added += changed.length;
    } else if (
      !s.serviceDetails.some(
        (d) => d.name.toLowerCase() === item.name.toLowerCase(),
      )
    ) {
      s.serviceDetails.push(item);
      if (!s.services.includes(item.name)) s.services.push(item.name);
      added++;
    }
  }
  if (kind === "services") await m.save(s);
  return { added, skipped: rows.length - added };
}
