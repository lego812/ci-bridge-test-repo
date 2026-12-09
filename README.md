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

## Jenkins 이미지 빌드와 GHCR 게시

[`ci-04-image-publish`](jenkins/ci-04-image-publish/Jenkinsfile) 잡은 Jenkins 작업공간에 체크아웃한 소스로 `npm test`를 실행한 뒤, 루트 `Dockerfile`로 이미지를 빌드합니다. 테스트와 빌드에 모두 성공한 `argocd-helm-lab` 체크아웃만 `ghcr.io/lego812/ci-bridge-itsm:<전체 커밋 SHA>`를 게시합니다. Kubernetes 배포는 Argo CD가 담당합니다.

### Jenkins 설정

1. `ci-04-image-publish`라는 새 **Pipeline** 잡을 만듭니다. **Definition**은 **Pipeline script from SCM**, **SCM**은 **Git**으로 선택합니다. 저장소는 `https://github.com/lego812/ci-bridge-test-repo.git`, **Branch Specifier**는 `*/argocd-helm-lab`, **Script Path**는 `jenkins/ci-04-image-publish/Jenkinsfile`로 설정합니다.
2. 이 잡에서 사용할 수 있는 Jenkins Credentials에 **Username with password**를 등록합니다. ID는 `ghcr-push`입니다. Username에는 GHCR에 게시할 GitHub 사용자명, Password에는 `write:packages` 권한이 있는 GitHub personal access token (classic)을 입력합니다. 해당 계정에 `lego812/ci-bridge-itsm` 패키지를 생성하거나 쓰는 권한이 있어야 합니다.
3. 잡을 실행할 에이전트 계정에서 `git --version`, `node --version`, `npm --version`, `docker --context default version`을 확인합니다. Node.js 24 이상과 npm이 필요합니다. Docker CLI가 설치되어 있고, Docker의 기본 컨텍스트로 접속하는 Linux 컨테이너 데몬에서 이미지를 빌드할 권한이 있어야 합니다. Windows 에이전트에서는 PowerShell도 사용할 수 있어야 합니다. 에이전트가 Docker Hub와 GHCR에 접속할 수 있어야 합니다.

### 첫 게시 확인

1. 대상 브랜치에 변경을 반영할 때 루트 `Dockerfile`도 포함합니다. Jenkins의 원격 체크아웃에 이 파일이 있어야 합니다.
2. Jenkins 콘솔에서 `Checkout`, `Test`, `Build Image`, `Push Image to GHCR`가 모두 성공했는지 확인합니다. `Published ghcr.io/lego812/ci-bridge-itsm:<SHA>`에 표시된 태그를 `Checkout`에 출력된 40자리 SHA와 대조합니다.
3. GitHub Packages의 `ci-bridge-itsm`에서 같은 40자리 태그가 있는지 확인합니다. Helm에 사용할 값은 확인한 태그입니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `src/` | 소개 페이지, 스타일, 장애 대응 예시, 이미지 |
| `test/site.test.mjs` | 페이지 기본 검사 |
| `.github/workflows/ci.yml` | GitHub Actions 테스트 실행 |
