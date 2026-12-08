import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { BASENAME } from "../lib/basename";

export function PreviewNotice() {
  const location = useLocation();
  const navigate = useNavigate();
  // Keep the explicit opt-in in the URL so refreshing after navigation stays in preview.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("preview") === "1") return;
    params.set("preview", "1");
    void navigate({ pathname: location.pathname, search: `?${params.toString()}`, hash: location.hash }, { replace: true });
  }, [location, navigate]);
  return <aside className="notice-bar" role="note">
    <p>本地前端预览：全部为虚构演示数据，未连接设备、数据库或 AI。保存和绑定操作已禁用。<br />
      <a href={`${BASENAME}/overview?preview=1`}>管理端预览</a>{" · "}
      <a href={`${BASENAME}/health?preview=1`}>个人健康预览</a>{" · "}
      <a href={`${BASENAME}/sign-in`}>退出预览</a>
    </p>
  </aside>;
}
