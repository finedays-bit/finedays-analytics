import { getMappings } from "@/lib/store";
import UploadClient from "@/components/UploadClient";
import { PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function Page() {
  await requireUser();
  const savedMappings = await getMappings();
  return (
    <>
      <PageHead
        title="POS 파일 올리기"
        sub="열 이름을 코드에 박아두지 않았습니다. 파일의 열을 그대로 보여드릴 테니 골라주세요 — 한 번 고르면 다음부터는 자동으로 맞춰집니다."
      />
      <UploadClient savedMappings={savedMappings} />
    </>
  );
}
