import { randomUUID } from "node:crypto";
import { readWallet } from "@/lib/wallet";
import { withdrawalAvailability } from "@/lib/withdrawal-input";
import { localWalletSimulationCustomer } from "@/lib/wallet-simulation";
import { WithdrawForm } from "./withdraw-form";

const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const status = { pending: "Chờ xử lý", paid: "Đã chi trả", rejected: "Từ chối" };

export async function WalletPanel({ customerId }: { customerId: string }) {
  const wallet = await readWallet(customerId);
  const simulation = localWalletSimulationCustomer() === customerId;
  return (
    <section className="converter wallet-card" aria-labelledby="wallet-title" id="vi-hoan-tien" tabIndex={-1}>
      <div className="converter-head"><h2 id="wallet-title">Số dư hoàn tiền</h2></div>
      <div className="converter-form wallet-body">
        {!wallet ? <p className="wallet-note" role="status">Ví hoàn tiền hiện chưa sẵn sàng.</p> : (
          <>
            <dl className="wallet-balances">
              <div className="wallet-available"><dt>Có thể rút</dt><dd>{money.format(BigInt(wallet.available))}</dd></div>
              <div><dt>Đang chờ rút</dt><dd>{money.format(BigInt(wallet.pending))}</dd></div>
              <div><dt>Đã chi trả</dt><dd>{money.format(BigInt(wallet.paid))}</dd></div>
            </dl>
            <WithdrawForm requestKey={randomUUID()} available={wallet.available} simulation={simulation}
              availability={withdrawalAvailability(wallet.available, wallet.canWithdraw)} />
            {wallet.withdrawals.length > 0 && (
              <div className="wallet-history">
                <h3>Yêu cầu rút gần đây</h3>
                <ul role="list">
                  {wallet.withdrawals.map((row) => (
                    <li key={row.id}>
                      <div><strong>{money.format(BigInt(row.amount))}</strong><p>TK •••• {row.bank_last4} · {date.format(row.created_at)}</p></div>
                      <span className="order-status" data-status={row.status === "paid" ? "confirmed" : row.status}>
                        {row.status === "pending" && row.approved_at ? "Đã duyệt · Chờ chi trả" : status[row.status]}
                        {row.simulation && " · Mô phỏng"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
