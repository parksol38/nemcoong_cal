# Vercel 배포 (Redeploy 버튼이 없을 때)

## 왜 Redeploy가 안 보이나요?

- GitHub 저장소가 **연결되지 않은** 프로젝트면 Redeploy 대신 **Connect Git** 만 보일 수 있습니다.
- CLI로만 만든 프로젝트도 같은 경우가 많습니다.

---

## 방법 1 — GitHub Actions (권장, 한 번만 설정)

### 1) Vercel 토큰 만들기

1. [vercel.com/account/tokens](https://vercel.com/account/tokens) 접속
2. **Create** → 이름 예: `github-deploy` → **Create Token**
3. 토큰 문자열 복사 (한 번만 보임)

### 2) GitHub Secret 등록

1. [github.com/parksol38/nemcoong_cal/settings/secrets/actions](https://github.com/parksol38/nemcoong_cal/settings/secrets/actions)
2. **New repository secret**
3. Name: `VERCEL_TOKEN`
4. Value: 위에서 복사한 토큰 → **Add secret**

### 3) 배포 실행

1. [github.com/parksol38/nemcoong_cal/actions](https://github.com/parksol38/nemcoong_cal/actions)
2. **Vercel Production Deploy** 워크플로 선택
3. **Run workflow** → Branch `main` → Run

또는 `main`에 push하면 자동 배포됩니다.

### 4) 확인

`https://shift-calendar-three.vercel.app/manifest.webmanifest` 에서  
`"name":"오늘도 출동"` 이면 성공입니다.

---

## 방법 2 — Vercel에서 Git 연결

1. [vercel.com](https://vercel.com) → **shift-calendar** 프로젝트
2. **Settings** → **Git**
3. **Connect Git Repository** → `parksol38/nemcoong_cal` → **main**
4. 연결 후 **Deployments** 탭 → **Create Deployment** (또는 main에 push)

배포 목록에서 특정 배포를 클릭하면 **⋯** 메뉴에 **Redeploy** 가 나타납니다.

---

## 방법 3 — PC 터미널

```bash
cd "D:\AI 활용\08. 교대근무표"
npx vercel login
npx vercel deploy --prod
```

---

## Supabase (배포와 별도)

SQL Editor에서 `supabase/migrate-deploy-v2-safe.sql` 실행 (근무 데이터는 유지, 메시지 이력만 비움).
