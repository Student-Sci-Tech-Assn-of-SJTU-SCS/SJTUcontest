import {
  Typography,
  Box,
  Divider,
  Button,
  CircularProgress,
} from "@mui/material";
import { DataGrid, createRowSelectionManager } from "@mui/x-data-grid";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { contestAPI } from "../../services/ContestServices";
import showMessage from "../../utils/message";
import { useConfirm } from "material-ui-confirm";

const ViewContests = () => {
  const confirm = useConfirm();

  const [loading, setLoading] = useState(false);
  const [contests, setContests] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [pageIndex, setPageIndex] = useState(1);
  const [totalMatches, setTotalMatches] = useState(0);
  const [refresh, setRefresh] = useState(0);

  const navigate = useNavigate();
  const pageSize = 10;

  // 获取比赛数据
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchContests = async () => {
      setLoading(true);
      setSelectedIds([]);
      setContests([]);

      try {
        const res = await contestAPI.getContests(
          pageIndex,
          pageSize,
          {},
          { signal },
        );
        if (res.success) {
          setContests(res.data.matches || []);
          setTotalMatches(res.data.total_matches);
        } else {
          showMessage(
            `获取比赛数据失败：${res.message || "未知错误。"}`,
            "error",
          );
        }
      } catch (err) {
        if (axios.isCancel(err)) return;
        // 其他管理员可能已删空这一页，按服务端返回的末页重试。
        const lastPage = err.response?.data?.data?.total_pages;
        if (
          err.response?.status === 404 &&
          lastPage >= 1 &&
          lastPage < pageIndex
        ) {
          setPageIndex(lastPage);
          return;
        }
        showMessage("网络错误，请稍后重试。", "error");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    fetchContests();
    return () => controller.abort();
  }, [pageIndex, pageSize, refresh]);

  const handleSelectionChange = (model) => {
    // 表头全选时，MUI 可能用 ids 表示排除项。只提交本页实际勾选的比赛。
    const selection = createRowSelectionManager(model);
    setSelectedIds(
      contests.map(({ id }) => id).filter((id) => selection.has(id)),
    );
  };

  // 删除所选比赛
  const handleDelete = async () => {
    if (loading || selectedIds.length === 0) return;

    const { confirmed } = await confirm({
      title: "确认删除",
      description: `确定要删除本页所选的 ${selectedIds.length} 个比赛吗？此操作不可撤销。`,
      confirmationText: "删除",
      cancellationText: "取消",
    });

    if (!confirmed) return;

    setLoading(true);
    const results = await Promise.allSettled(
      selectedIds.map((id) => contestAPI.deleteContest(id)),
    );
    const deleted = results.filter((r) => r.status === "fulfilled").length;
    if (deleted === selectedIds.length) {
      showMessage("比赛删除成功！", "success");
    } else {
      showMessage(
        `已删除 ${deleted} 个比赛，${selectedIds.length - deleted} 个删除失败`,
        "error",
      );
    }

    // 重新拉取本页以补齐空位。删空末页时回到上一页。
    const lastPage = Math.max(
      1,
      Math.ceil((totalMatches - deleted) / pageSize),
    );
    setPageIndex(Math.min(pageIndex, lastPage));
    setRefresh((value) => value + 1);
  };

  const columns = [
    // { field: "id", headerName: "UUID", width: 100 },
    { field: "name", headerName: "比赛名称", flex: 1, minWidth: 160 },
    { field: "year", headerName: "年份", width: 60 },
    { field: "description", headerName: "描述", flex: 1.5, minWidth: 180 },
    {
      field: "actions",
      headerName: "操作",
      width: 190,
      headerAlign: "center",
      align: "center",
      renderCell: (params) => (
        <Box
          sx={{
            display: "flex",
            gap: 1,
            height: "100%",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Button
            size="small"
            variant="contained"
            onClick={() => navigate(`/admin/edit-contest/${params.row.id}`)}
          >
            编辑
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() =>
              navigate(`/admin/contest-registration/${params.row.id}`)
            }
          >
            报名详情
          </Button>
        </Box>
      ),
    },
  ];

  return (
    <Box
      sx={{
        px: { xs: 0, md: 5 },
        py: 5,
        transition: "width 0.5s ease",
      }}
    >
      <Typography
        variant="h4"
        fontWeight={700}
        gutterBottom
        sx={{ letterSpacing: 1, color: "#222", textAlign: "center" }}
      >
        管理比赛
      </Typography>
      <Divider sx={{ mb: 4, mx: "auto", width: 120, borderColor: "#1976d2" }} />

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Box display="flex" justifyContent="flex-end" mb={2}>
            <Button
              variant="contained"
              color="error"
              disabled={selectedIds.length === 0}
              onClick={handleDelete}
            >
              批量删除
            </Button>
          </Box>

          <div style={{ height: 600, width: "100%" }}>
            <DataGrid
              rows={contests}
              columns={columns}
              checkboxSelection
              rowSelectionModel={{ type: "include", ids: new Set(selectedIds) }}
              onRowSelectionModelChange={handleSelectionChange}
              paginationMode="server"
              rowCount={totalMatches}
              paginationModel={{ page: pageIndex - 1, pageSize }}
              pageSizeOptions={[pageSize]}
              onPaginationModelChange={(model) => {
                if (model.page !== pageIndex - 1) {
                  setPageIndex(model.page + 1);
                }
              }}
              localeText={{
                footerRowSelected: (count) =>
                  `${count.toLocaleString()} 行已选择`,
                paginationDisplayedRows: ({ from, to, count }) =>
                  `${from}–${to} 共 ${count}`,
              }}
            />
          </div>
        </>
      )}
    </Box>
  );
};

export default ViewContests;
