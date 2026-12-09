# ITSM 가이드

IT 서비스 관리(ITSM)의 개념과 주요 활동을 한국어로 소개하는 CI/CD 실습 프로젝트입니다. 장애 대응 예시에서 사내 메일 장애를 접수하고 복구하는 네 단계를 살펴볼 수 있습니다.

## 로컬에서 실행하기

브라우저에서 [src/index.html](src/index.html)을 열면 페이지를 볼 수 있습니다. 테스트는 Node.js 24 이상에서 실행할 수 있으며, 별도로 설치할 npm 패키지는 없습니다.

```bash
npm test
```

테스트는 JavaScript 문법, 페이지 내부 링크, 정적 파일 경로, 장애 대응 탭과 패널의 연결을 확인합니다.

## GitHub Actions 실습

`main`에 push하거나 `main`을 대상으로 Pull Request를 열거나 갱신하면 [ITSM Guide Tests](.github/workflows/ci.yml) 워크플로가 `npm test`를 실행합니다.

1. 실습 브랜치에서 `src/index.html`을 수정한 뒤 `main`을 대상으로 Pull Request를 열고 **Checks** 탭에서 테스트 결과를 확인합니다.
2. 실패 흐름을 실습하려면 `id="practices"`를 `id="practices-check"`로 바꿔 push합니다. 링크 검사 실패를 확인한 뒤 ID를 되돌리면 검사가 다시 통과합니다.

## Jenkins 이미지 게시와 배포 태그 갱신

[`ci-04-image-publish`](jenkins/ci-04-image-publish/Jenkinsfile) 잡은 `main`을 체크아웃해 `npm test`를 실행하고, 루트 `Dockerfile`로 이미지를 빌드해 `ghcr.io/lego812/ci-bridge-test-image:<전체 커밋 SHA>`에 게시합니다. 게시가 성공하면 `release`의 `app/values.yaml`에 방금 게시한 이미지 저장소와 태그를 반영합니다. 같은 SHA를 다시 게시해도 `release`에 커밋을 추가하지 않습니다.

Argo CD는 `targetRevision: release`, `path: app`의 차트를 읽어 Sync 시 배포합니다.

### Jenkins 설정

1. `ci-04-image-publish` Pipeline 잡의 Definition을 **Pipeline script from SCM**, SCM을 **Git**으로 설정합니다. 저장소는 `https://github.com/lego812/ci-bridge-test-repo.git`, Branch Specifier는 `*/main`, Script Path는 `jenkins/ci-04-image-publish/Jenkinsfile`입니다. 첫 실행에서 Jenkinsfile의 SCM 폴링이 등록됩니다. 폴링 대상은 잡의 `main` 체크아웃이며, 태그를 갱신할 때는 별도의 Git 명령으로 `release`를 가져옵니다.
2. GHCR 게시에는 기존 **Username with password** 자격 증명 `ghcr-push`를 사용합니다. GitHub 사용자와 토큰에는 `lego812/ci-bridge-test-image`에 이미지를 게시할 권한이 필요합니다.
3. `release` 갱신 전용 **Username with password** 자격 증명을 `gitops-push` ID로 등록합니다. Username에는 GitHub 사용자명, Password에는 해당 저장소에 쓸 수 있는 GitHub 토큰을 입력합니다. 이 계정이 브랜치 규칙에 따라 `release`에 푸시할 수 있어야 합니다. 원격 `release`에는 `app/values.yaml`이 있어야 합니다.
4. 에이전트에는 Git, Node.js 24 이상, npm, Docker CLI가 필요합니다. `docker --context default version`으로 Linux 컨테이너 데몬에 접속할 수 있는지 확인합니다. Windows 에이전트에는 PowerShell도 필요합니다. 에이전트는 GitHub, Docker Hub, GHCR에 접속할 수 있어야 합니다.

### 첫 배포 확인

1. Jenkins 콘솔의 `Published` 메시지와 GitHub Packages의 `ci-bridge-test-image`에서 `main` 체크아웃의 40자리 SHA 태그를 확인합니다.
2. `Update GitOps Release` 단계가 성공하면 원격 `release`의 `app/values.yaml`에서 `image.tag`가 그 SHA와 일치하는지 확인합니다. 푸시가 다른 변경과 충돌하면 `release`를 확인한 뒤 잡을 다시 실행할 수 있습니다.
3. Argo CD에서 `release`를 대상으로 Sync한 뒤 Deployment의 이미지 태그를 확인합니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `src/` | 소개 페이지, 스타일, 장애 대응 예시, 이미지 |
| `test/site.test.mjs` | 페이지 기본 검사 |
| `.github/workflows/ci.yml` | GitHub Actions 테스트 실행 |
