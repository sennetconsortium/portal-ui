import dynamic from "next/dynamic";
import {useContext, useEffect, useState} from 'react'
import PropTypes from 'prop-types'
import {opsDict, ResultsPerPage} from "./ResultsPerPage";
import TableResultsContext from "@/context/TableResultsContext";
import ColumnsDropdown from "./ColumnsDropdown";
import {eq} from '@/components/custom/js/functions'
import {COLS_ORDER_KEY} from "@/config/config";
import Spinner from '@/components/custom/Spinner';
import SearchActions from "@/components/custom/search/SearchActions";
import useSelectedRows from "@/hooks/useSelectedRows";

const DataTable = dynamic(() => import('react-data-table-component'), {
  ssr: false,
});

/**
 *
 * @param {function} getTableColumns Returns a list of DataTable type columns
 * @param {function} onCheckboxChange A function to run on change of DataTable checkbox
 * @param {bool} disableRowClick Whether or not to disable row clicks
 * @param {string} tableClassName
 * @param {bool} selectableRows
 * @param {array} defaultHiddenColumns List of DataTable type column.name
 * @param {function} searchContext The current context of the table, could be based on certain selected facets
 * @param {int} totalRows Number of rows for data table, useful when dealing with query aggregations and count won't be the rawResponse.record_count
 * @param {bool} isBusy
 * @param {string} index (entities | files) The type of search index
 * @param {object} searchActionHandlers An object of callbacks for various search actions. getModalSelectedFiles: Returns a list of files selected in row level FileTree modal
 * @returns
 */
function ResultsBlock({getTableColumns, onCheckboxChange, disableRowClick, tableClassName = '', selectableRows,
    exportKind, defaultHiddenColumns = [], searchContext, totalRows, isBusy, index, searchActionHandlers}) {

    const {
        getTableData,
        noResultsMessage,
        inModal,
        rows,
        handleSort,
        currentColumns,
        filters,
        handleRowsPerPageChange,
        handleOnRowClicked,
        handlePageChange,
        isSearching,
        setIsSearching,
        rawResponse,
        updateTablePagination,
        pageSize,
        pageNumber,
        raw,
        resultsPerPage
    } = useContext(TableResultsContext)

    useEffect(() => {
        if (isBusy !== undefined) {
            setIsSearching(isBusy)
        }
    }, [isBusy]);

    const [hiddenColumns, setHiddenColumns] = useState(null)
    const {selectedRows, handleRowSelected, rowSelectCriteria  } = useSelectedRows({filters, pageNumber, pageSize, onCheckboxChange})
    const [_, setRefresh] = useState(new Date().getMilliseconds())

    const paginationTotalRows = totalRows !== undefined ? totalRows : rawResponse.record_count
    const _selectableRows = selectableRows !== undefined ? selectableRows : (!inModal || eq(index, 'files'))

    return (
        <>
            <div className='sui-layout-main-header'>
                <div className='sui-layout-main-header__inner'>

                    <SearchActions handleOnRowClicked={handleOnRowClicked}  context={index} setRefresh={setRefresh}
                    inModal={inModal} exportKind={exportKind} selectedRows={selectedRows} filters={filters} data={getTableData()}
                    raw={raw} hiddenColumns={hiddenColumns} columns={currentColumns.current} actionHandlers={searchActionHandlers} />

                    <div className='sui-tools-right'>
                        {rows.length > 0 && <ColumnsDropdown searchContext={searchContext} filters={filters} defaultHiddenColumns={defaultHiddenColumns} getTableColumns={getTableColumns} setHiddenColumns={setHiddenColumns}
                                        currentColumns={currentColumns.current} />}
                        <ResultsPerPage updateTablePagination={updateTablePagination}
                                        resultsPerPage={pageSize}
                                        setResultsPerPage={handleRowsPerPageChange}
                                        totalRows={paginationTotalRows}  />
                    </div>
                </div>
            </div>


            {<DataTable
                        key={resultsPerPage}
                        onColumnOrderChange={cols => {
                            currentColumns.current.current = cols
                            const headers = cols.map((col) => eq(typeof col.name, 'string') ? col.name : col.id)
                            localStorage.setItem(COLS_ORDER_KEY(searchContext()), JSON.stringify(headers))
                        }}
                        className={`rdt_Results ${!inModal ? 'rdt_Results--hascheckboxes' : ''} ${tableClassName}`}
                        columns={getTableColumns(hiddenColumns)}
                        data={getTableData()}
                        theme={'plain'}
                        defaultSortAsc={false}
                        onSort={handleSort}
                        sortServer
                        pointerOnHover={true}
                        highlightOnHover={true}
                        noDataComponent={noResultsMessage}
                        onChangePage={handlePageChange}
                        onChangeRowsPerPage={handleRowsPerPageChange}
                        onRowClicked={!disableRowClick ? handleOnRowClicked : undefined}
                        paginationPerPage={resultsPerPage}
                        paginationRowsPerPageOptions={Object.keys(opsDict)}
                        pagination
                        paginationServer
                        //paginationServerOptions={{persistSelectedOnPageChange: true, persistSelectedOnSort: true}}
                        paginationDefaultPage={pageNumber}
                        paginationTotalRows={paginationTotalRows}
                        progressPending={isSearching}
                        progressComponent={<Spinner />}
                        responsive={true}
                        selectableRowSelected={rowSelectCriteria}
                        selectableRows={_selectableRows}
                        onSelectedRowsChange={handleRowSelected}
                        selectableRowsVisibleOnly={true}
                />}
        </>
    )
}

ResultsBlock.propTypes = {
    getTableColumns: PropTypes.func.isRequired,
    disableRowClick: PropTypes.bool,
    tableClassName: PropTypes.string,
    defaultHiddenColumns: PropTypes.array,
    searchContext: PropTypes.func
}

export default ResultsBlock
