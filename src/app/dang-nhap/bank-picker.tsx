"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import banks from "@/lib/vietnam-banks.json";

type Bank = (typeof banks)[number];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");
}

function BankLogo({ bank }: { bank: Bank }) {
  return <Image src={`/banks/${bank.bin}.webp`} width={86} height={30} alt="" className="bank-logo" unoptimized />;
}

export function BankPicker({ bankId, onChange }: { bankId: string; onChange: (bankId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const selected = banks.find(bank => bank.bin === bankId);
  const term = normalize(query.trim());
  const filtered = term ? banks.filter(bank => normalize(`${bank.shortName} ${bank.name} ${bank.code}`).includes(term)) : banks;
  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!picker.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function close(returnFocus = false) {
    setOpen(false);
    setQuery("");
    if (returnFocus) trigger.current?.focus();
  }

  function choose(bank: Bank) {
    onChange(bank.bin);
    close(true);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    }
    if (event.target === search.current && event.key === "Enter") {
      event.preventDefault();
      if (filtered.length) choose(filtered[0]);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const options = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-bank-option]")];
      if (!options.length) return;
      event.preventDefault();
      const index = options.findIndex(option => option === event.target);
      const next = event.key === "ArrowDown" ? Math.min(index + 1, options.length - 1) : index - 1;
      if (next < 0) search.current?.focus();
      else options[next].focus();
    }
  }

  return (
    <div ref={picker} className="withdraw-field bank-picker" onKeyDown={handleKeys} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <label id="withdraw-bank-label" htmlFor="withdraw-bank">Tên ngân hàng</label>
      <input type="hidden" name="bank" value={bankId} />
      <button type="button" ref={trigger} id="withdraw-bank" className="bank-trigger" aria-labelledby="withdraw-bank-label withdraw-bank-value"
        aria-expanded={open} aria-controls={open ? "withdraw-bank-options" : undefined} onClick={() => {
          if (open) close();
          else setOpen(true);
        }}>
        {selected && <BankLogo bank={selected} />}
        <span id="withdraw-bank-value">{selected?.shortName ?? "Chọn ngân hàng"}</span>
      </button>
      {open && (
        <div className="bank-popup" id="withdraw-bank-options">
          <input ref={search} type="search" aria-label="Tìm ngân hàng" aria-describedby="withdraw-bank-help" placeholder="Tên hoặc mã ngân hàng" value={query}
            onChange={event => setQuery(event.target.value)} />
          <p id="withdraw-bank-help" className="sr-only">Dùng phím mũi tên để chuyển giữa các ngân hàng. Nhấn Enter để chọn hoặc Escape để đóng.</p>
          {filtered.length ? (
            <ul className="bank-options" role="list">
              {filtered.map((bank, index) => (
                <li key={bank.bin}>
                  <button type="button" className="bank-option" data-bank-option tabIndex={index === 0 ? 0 : -1} aria-pressed={bank.bin === bankId}
                    onClick={() => choose(bank)}>
                    <BankLogo bank={bank} />
                    <span><strong>{bank.shortName}</strong><small>{bank.name}</small></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="bank-empty" role="status">Không tìm thấy ngân hàng.</p>}
        </div>
      )}
    </div>
  );
}
