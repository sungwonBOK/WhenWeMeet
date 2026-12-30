import { EditableMessage } from "@/components/EditableMessage";

interface ShareLinkProps {
  title: string;
  url: string;
}

export function ShareLink({ title, url }: ShareLinkProps) {
  return (
    <section className="panel highlight">
      <h2>단톡방에 링크를 보내세요</h2>
      <p className="muted">
        받은 사람은 로그인 없이 이름만 고르고 답할 수 있습니다.
      </p>
      <EditableMessage
        autoText={`[${title}] 가능한 시간을 골라 주세요. 로그인 없이 30초면 끝나요.\n${url}`}
        copyLabel="초대 문구 복사"
        id="invite"
        label="단톡방에 올릴 문구 (고쳐서 보낼 수 있습니다)"
      />
    </section>
  );
}
